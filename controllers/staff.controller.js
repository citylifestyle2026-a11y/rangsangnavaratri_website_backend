const staffService = require("../services/staff.service");
// create staff
const createStaff = async (req, res, next) => {
  try {
    // TEMP DEBUG — remove after confirming upload works
    const result = await staffService.createStaff(
      req.user,
      req.body,
      req.file
    );

    return res.status(201).json({
      success: true,
      message: "Staff created successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};
// get staff
const getStaffList = async (req, res, next) => {
  try {
    const result = await staffService.getStaffList(req.query);

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};
// edit staff
const updateStaff = async (req, res, next) => {
  try {

    const result = await staffService.updateStaff(
      req.params.id,
      req.body,
      req.file
    );

    return res.status(200).json({
      success: true,
      message: "Staff updated successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};
// delete staff
const deleteStaff = async (req, res, next) => {
  try {
    await staffService.deleteStaff(req.params.id);

    return res.status(200).json({
      success: true,
      message: "Staff deleted successfully",
    });
  } catch (error) {
    next(error);
  }
};
module.exports = {
  createStaff,
  getStaffList,
  updateStaff,
  deleteStaff,
};
