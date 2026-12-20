const express = require("express");
const Router = express.Router();
const mechanicController = require("../controllers/mechanic");
const authMiddleware = require("../middleware/auth");

Router.get("/recap/monthly", authMiddleware.verifyToken, mechanicController.getMonthlyRecap);
Router.get("/cashbons", authMiddleware.verifyToken, mechanicController.getCashbons);
Router.post("/cashbons", authMiddleware.verifyToken, authMiddleware.isSuperAdmin, mechanicController.createCashbon);
Router.delete("/cashbons/:cashbonId", authMiddleware.verifyToken, authMiddleware.isSuperAdmin, mechanicController.deleteCashbon);
Router.post("/manual-job", authMiddleware.verifyToken, mechanicController.createManualJob);
Router.delete("/manual-job/:id", authMiddleware.verifyToken, mechanicController.deleteManualJob);
Router.put("/job-mechanic/:itemId", authMiddleware.verifyToken, authMiddleware.isSuperAdmin, mechanicController.updateJobMechanic);
Router.get("/", authMiddleware.verifyToken, mechanicController.getAllMechanics);
Router.get("/:id", authMiddleware.verifyToken, mechanicController.getMechanicById);
Router.post("/", authMiddleware.verifyToken, mechanicController.createMechanic);
Router.put("/:id", authMiddleware.verifyToken, mechanicController.updateMechanic);
Router.delete("/:id", authMiddleware.verifyToken, mechanicController.deleteMechanic);

module.exports = Router;
