const roleService = require("../services/role.service");
const asyncHandler = require("../utils/asyncHandler");

const getRoles = asyncHandler(async (req, res) => {
  const result = await roleService.getRoles(req.query);

  res.status(200).json({ success: true, ...result });
});

const createRole = asyncHandler(async (req, res) => {
  const role = await roleService.createRole(req.body);

  res.status(201).json({
    success: true,
    message: "Role created successfully",
    data: role,
  });
});

const updateRole = asyncHandler(async (req, res) => {
  const role = await roleService.updateRole(req.params.id, req.body);

  res.status(200).json({
    success: true,
    message: "Role updated successfully",
    data: role,
  });
});

const deleteRole = asyncHandler(async (req, res) => {
  await roleService.deleteRoles([req.params.id]);

  res.status(200).json({ success: true, message: "Role deleted successfully" });
});

const deleteManyRoles = asyncHandler(async (req, res) => {
  const { deleted } = await roleService.deleteRoles(req.body.ids);

  res.status(200).json({
    success: true,
    message: `${deleted} role(s) deleted successfully`,
  });
});

module.exports = { getRoles, createRole, updateRole, deleteRole, deleteManyRoles };
