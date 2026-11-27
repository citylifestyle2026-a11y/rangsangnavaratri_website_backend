const permissionService = require("../services/permission.service");
const asyncHandler = require("../utils/asyncHandler");

const getPermissions = asyncHandler(async (req, res) => {
  const result = await permissionService.getPermissions(req.query);

  res.status(200).json({ success: true, ...result });
});

const createPermission = asyncHandler(async (req, res) => {
  const permission = await permissionService.createPermission(req.body);

  res.status(201).json({
    success: true,
    message: "Permission created successfully",
    data: permission,
  });
});

const updatePermission = asyncHandler(async (req, res) => {
  const permission = await permissionService.updatePermission(req.params.id, req.body);

  res.status(200).json({
    success: true,
    message: "Permission updated successfully",
    data: permission,
  });
});

const deletePermission = asyncHandler(async (req, res) => {
  await permissionService.deletePermissions([req.params.id]);

  res.status(200).json({ success: true, message: "Permission deleted successfully" });
});

const deleteManyPermissions = asyncHandler(async (req, res) => {
  const { deleted } = await permissionService.deletePermissions(req.body.ids);

  res.status(200).json({
    success: true,
    message: `${deleted} permission(s) deleted successfully`,
  });
});

module.exports = {
  getPermissions,
  createPermission,
  updatePermission,
  deletePermission,
  deleteManyPermissions,
};
