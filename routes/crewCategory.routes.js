const express = require("express");
const router = express.Router();

const { protect } = require("../middlewares/auth.middleware");
const { requirePermission } = require("../middlewares/authorize.middleware");
const controller = require("../controllers/crewCategory.controller");

router.use(protect);

// The Crew Member form needs the category list for its dropdown, so anyone
// who can read OR create/update crew members may also list categories.
router.get(
  "/",
  requirePermission("read crewCategory", "read crew", "create crew", "update crew"),
  controller.getCrewCategories
);
router.post("/", requirePermission("create crewCategory"), controller.createCrewCategory);
router.put("/:id", requirePermission("update crewCategory"), controller.updateCrewCategory);
router.delete("/:id", requirePermission("delete crewCategory"), controller.deleteCrewCategory);

module.exports = router;
