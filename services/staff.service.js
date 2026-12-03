const User = require("../models/staff.model");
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

// What the Staff list / forms receive: `role` stays "checker" (account type),
// `roleId` is the Role's id and `roleName` its name.
const presentStaff = (staffDoc) => {
  const staff = staffDoc.toObject ? staffDoc.toObject() : { ...staffDoc };
  const role = staff.roleId && typeof staff.roleId === "object" && staff.roleId.name ? staff.roleId : null;

  staff.roleName = role ? role.name : staff.role || "checker";
  staff.roleId = staff.roleId ? staff.roleId._id || staff.roleId : null;

  return staff;
};
// create staff
const createStaff = async (creator, data, file) => {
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
    console.log("[DEBUG] createStaff local upload result:", uploadedImage);

    profileImage = uploadedImage.url;
    profileImagePublicId = uploadedImage.public_id;
  }

  // TEMP DEBUG — remove after confirming upload works
  console.log("[DEBUG] createStaff before User.create ->", {
    profileImage,
    profileImagePublicId,
  });

  const staff = await User.create({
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

  await staff.populate("roleId", "name");

  return presentStaff(staff);
};
// get staff
const getStaffList = async (query) => {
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

  const staffList = await User.find(filter)
    .select("-password")
    .populate("createdBy", "name")
    .populate("roleId", "name")
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const total = await User.countDocuments(filter);

  return {
    users: staffList.map(presentStaff),
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
};
// update staff
const updateStaff = async (id, data, file) => {
  const {
    name,
    mobile,
    email,
    password,
    status,
  } = data;

  const staff = await User.findById(id);

  if (!staff) {
    throw new AppError("Staff not found", 404);
  }

  // Mobile Duplicate Check
  if (mobile && mobile !== staff.mobile) {
    const mobileExists = await User.findOne({
      mobile,
      _id: { $ne: id },
    });

    if (mobileExists) {
      throw new AppError("Mobile already exists", 409);
    }
  }

  // Email Duplicate Check
  if (email && email !== staff.email) {
    const emailExists = await User.findOne({
      email,
      _id: { $ne: id },
    });

    if (emailExists) {
      throw new AppError("Email already exists", 409);
    }
  }

  let profileImage = staff.profileImage;
  let profileImagePublicId = staff.profileImagePublicId;

  if (file) {
    if (profileImagePublicId) {
      await deleteImage(profileImagePublicId);
    }

    const uploadedImage = await uploadImage(
      file,
      "event-management/users"
    );

    // TEMP DEBUG — remove after confirming upload works
    console.log("[DEBUG] updateStaff local upload result:", uploadedImage);

    profileImage = uploadedImage.url;
    profileImagePublicId = uploadedImage.public_id;
  }

  // TEMP DEBUG — remove after confirming upload works
  console.log("[DEBUG] updateStaff before findByIdAndUpdate ->", {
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

  const updatedStaff = await User.findByIdAndUpdate(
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

  return presentStaff(updatedStaff);
};
// delete
const deleteStaff = async (id) => {
  const staff = await User.findById(id);

  if (!staff) {
    throw new AppError("Staff not found", 404);
  }
  if (staff.profileImagePublicId) {
    await deleteImage(staff.profileImagePublicId);
  }

  await User.findByIdAndDelete(id);

  return staff;
};
module.exports = {
  createStaff,
  getStaffList,
  updateStaff,
  deleteStaff
};
