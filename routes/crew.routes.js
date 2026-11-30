const express = require("express");
const router = express.Router();

const { protect } = require("../middlewares/auth.middleware");
const { requirePermission } = require("../middlewares/authorize.middleware");
const controller = require("../controllers/crew.controller");

router.use(protect);

router.get("/", requirePermission("read crew"), controller.getCrew);
router.post("/", requirePermission("create crew"), controller.createCrew);
router.put("/:id", requirePermission("update crew"), controller.updateCrew);
router.delete("/:id", requirePermission("delete crew"), controller.deleteCrew);

module.exports = router;
