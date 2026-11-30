const crewService = require("../services/crew.service");
const asyncHandler = require("../utils/asyncHandler");

const getCrew = asyncHandler(async (req, res) => {
  const result = await crewService.getCrew(req.query);
  res.status(200).json({ success: true, ...result });
});

const createCrew = asyncHandler(async (req, res) => {
  const data = await crewService.createCrew(req.body, req.user);
  res.status(201).json({ success: true, message: "Crew Member created successfully", data });
});

const updateCrew = asyncHandler(async (req, res) => {
  const data = await crewService.updateCrew(req.params.id, req.body);
  res.status(200).json({ success: true, message: "Crew Member updated successfully", data });
});

const deleteCrew = asyncHandler(async (req, res) => {
  await crewService.deleteCrew(req.params.id);
  res.status(200).json({ success: true, message: "Crew Member deleted successfully" });
});

module.exports = { getCrew, createCrew, updateCrew, deleteCrew };
