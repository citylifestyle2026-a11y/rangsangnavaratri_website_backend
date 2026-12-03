const User = require("../models/user.model");
const AppError = require("../utils/AppError");
const { normalizeMobileSearchTerm } = require("../utils/normalizeMobileNumber");
const uploadImage = require("../utils/localUpload.util");
const deleteImage = require("../utils/deleteLocalFile");
const { resolveRoleInput } = require("./role.service");
const { toLegacyPermissions } = require("../utils/rbac");

// The two permission strings the old screens understand, derived from a Role
// so the old `permissions` array on the User never disagrees with the role.
const legacyFromRole = (role) =>
  role
    ? toLegacyPermissions((role.permissions || []).map((p) => p.name))
    : [];

// What the Users list / forms receive: `role` stays "checker" (account type),
// `roleId` is the Role's id and `roleName` its name.
const presentUser = (userDoc) => {
  const user = userDoc.toObject ? userDoc.toObject() : { ...userDoc };
  const role = user.roleId && typeof user.roleId === "object" && user.roleId.name ? user.roleId : null;

  user.roleName = role ? role.name : user.role || "checker";
  user.roleId = user.roleId ? user.roleId._id || user.roleId : null;

  return user;
};
// create user
const createUser = async (creator, data, file) => {
  if (!creator?._id) {
    throw new AppError("Authenticated creator is required", 401);
  }

  const {
    name,
    mobile,
    password,
    confirmPassword,
  } = data;

  const email = data.email?.trim() || null;

  // permissions may arrive as a real array (JSON request) or as
  // repeated multipart/form-data fields (parsed by multer/express as a
  // single string or an array of strings) — normalize to a clean array
  // either way. Unrecognized values are dropped rather than rejected so
  // a stray/legacy value can never silently grant an unintended screen.
  const role = await resolveRoleInput(data.role);
  const permissions = legacyFromRole(role);

  if (!name || !mobile || !password || !confirmPassword) {
    throw new AppError("All required fields are mandatory", 400);
  }

  if (password !== confirmPassword) {
    throw new AppError("Password and Confirm Password do not match", 400);
  }

  const mobileExist = await User.findOne({ mobile, status: "active" });

  if (mobileExist) {
    throw new AppError("Mobile already exists", 409);
  }

  if (email) {
    const emailExist = await User.findOne({ email, status: "active" });

    if (emailExist) {
      throw new AppError("Email already exists", 409);
    }
  }
  let profileImage = "";
  let profileImagePublicId = "";

  if (file) {
    const uploadedImage = await uploadImage(
      file,
      "event-management/users"
    );

    // TEMP DEBUG — remove after confirming upload works
    console.log("[DEBUG] createUser local upload result:", uploadedImage);

    profileImage = uploadedImage.url;
    profileImagePublicId = uploadedImage.public_id;
  }

  // TEMP DEBUG — remove after confirming upload works
  console.log("[DEBUG] createUser before User.create ->", {
    profileImage,
    profileImagePublicId,
  });

  const user = await User.create({
    name,
    mobile,
    email,
    password,
    profileImage,
    role: "checker",
    roleId: role ? role._id : null,
    permissions,
    profileImagePublicId,
    createdBy: creator._id,
    createdByModel: creator.role === "admin" ? "Admin" : "User",
  });

  await user.populate("roleId", "name");

  return presentUser(user);
};
// get user
const getUsers = async (query) => {
  const page = parseInt(query.page) || 1;
  const limit = parseInt(query.limit) || 10;
  // A full number typed as "+91 98765 43210" / "919876543210" still finds
  // the 10-digit stored mobile.
  const search = normalizeMobileSearchTerm(query.search || "");

  const skip = (page - 1) * limit;

  const filter = {
    role: "checker",
    status: "active",

  };

  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: "i" } },
      { email: { $regex: search, $options: "i" } },
      { mobile: { $regex: search, $options: "i" } },
    ];
  }

  const users = await User.find(filter)
    .select("-password")
    .populate("createdBy", "name")
    .populate("roleId", "name")
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const total = await User.countDocuments(filter);

  return {
    users: users.map(presentUser),
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
};
// update user
const updateUser = async (id, data, file) => {
  const {
    name,
    mobile,
    email,
    password,
    status,
  } = data;

  const user = await User.findById(id);

  if (!user) {
    throw new AppError("User not found", 404);
  }

  // Mobile Duplicate Check
  if (mobile && mobile !== user.mobile) {
    const mobileExists = await User.findOne({
      mobile,
      _id: { $ne: id },
    });

    if (mobileExists) {
      throw new AppError("Mobile already exists", 409);
    }
  }

  // Email Duplicate Check
  if (email && email !== user.email) {
    const emailExists = await User.findOne({
      email,
      _id: { $ne: id },
    });

    if (emailExists) {
      throw new AppError("Email already exists", 409);
    }
  }

  let profileImage = user.profileImage;
  let profileImagePublicId = user.profileImagePublicId;

  if (file) {
    if (profileImagePublicId) {
      await deleteImage(profileImagePublicId);
    }

    const uploadedImage = await uploadImage(
      file,
      "event-management/users"
    );

    // TEMP DEBUG — remove after confirming upload works
    console.log("[DEBUG] updateUser local upload result:", uploadedImage);

    profileImage = uploadedImage.url;
    profileImagePublicId = uploadedImage.public_id;
  }

  // TEMP DEBUG — remove after confirming upload works
  console.log("[DEBUG] updateUser before findByIdAndUpdate ->", {
    profileImage,
    profileImagePublicId,
  });

  // Changing the Role also refreshes the old `permissions` array from it
  const roleInput = typeof data.role === "string" ? data.role.trim() : "";
  let roleChange = {};

  if (roleInput) {
    const role = await resolveRoleInput(roleInput);
    roleChange = {
      roleId: role ? role._id : null,
      permissions: legacyFromRole(role),
    };
  }

  const updatedUser = await User.findByIdAndUpdate(
    id,
    {
      name,
      mobile,
      email,
      status,
      profileImage,
      profileImagePublicId,
      ...(password && { password }),
      ...roleChange,
    },
    {
      new: true,
      runValidators: true,
    }
  )
    .select("-password")
    .populate("roleId", "name");

  return presentUser(updatedUser);
};
// delete
const deleteUser = async (id) => {
  const user = await User.findById(id);

  if (!user) {
    throw new AppError("User not found", 404);
  }
  if (user.profileImagePublicId) {
    await deleteImage(user.profileImagePublicId);
  }

  await User.findByIdAndDelete(id);

  return user;
};
module.exports = {
  createUser,
  getUsers,
  updateUser,
  deleteUser
};