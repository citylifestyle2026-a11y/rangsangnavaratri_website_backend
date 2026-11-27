const express = require("express");
const router = express.Router();

const roleController = require("../controllers/role.controller");
const { protect } = require("../middlewares/auth.middleware");
const authorize = require("../middlewares/authorize.middleware");

// Role management is for Admin accounts only. (This route used to be open to
// everyone and only returned a fixed "Checker" object — it now lists real roles.)
router.use(protect, authorize("admin"));

router.get("/", roleController.getRoles);
router.post("/", roleController.createRole);

// must stay above "/:id" so "delete-many" is not read as an id
router.post("/delete-many", roleController.deleteManyRoles);

router.put("/:id", roleController.updateRole);
router.delete("/:id", roleController.deleteRole);

module.exports = router;
