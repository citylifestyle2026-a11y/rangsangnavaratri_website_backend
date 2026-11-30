const service = require("../services/crewCategory.service");
const asyncHandler = require("../utils/asyncHandler");

const getCrewCategories = asyncHandler(async (req, res) => {
  const result = await service.getCrewCategories(req.query);
  res.status(200).json({ success: true, ...result });
});

const createCrewCategory = asyncHandler(async (req, res) => {
  const data = await service.createCrewCategory(req.body, req.user);
  res.status(201).json({ success: true, message: "Crew Category created successfully", data });
});

const updateCrewCategory = asyncHandler(async (req, res) => {
  const data = await service.updateCrewCategory(req.params.id, req.body);
  res.status(200).json({ success: true, message: "Crew Category updated successfully", data });
});

const deleteCrewCategory = asyncHandler(async (req, res) => {
  await service.deleteCrewCategory(req.params.id);
  res.status(200).json({ success: true, message: "Crew Category deleted successfully" });
});

module.exports = { getCrewCategories, createCrewCategory, updateCrewCategory, deleteCrewCategory };
