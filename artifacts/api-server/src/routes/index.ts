import { Router, type IRouter } from "express";
import healthRouter from "./health";
import submissionsRouter from "./submissions";
import incidentsRouter from "./incidents";
import resolutionsRouter from "./resolutions";
import aiFeedbackRouter from "./ai-feedback";
import analyticsRouter from "./analytics";
import adminRouter from "./admin";
import whatsappRouter from "./whatsapp";
import webhookRouter from "./webhook";

const router: IRouter = Router();

router.use(healthRouter);
router.use(submissionsRouter);
router.use(incidentsRouter);
router.use(resolutionsRouter);
router.use(aiFeedbackRouter);
router.use(analyticsRouter);
router.use(adminRouter);
router.use(webhookRouter);
router.use(whatsappRouter);

export default router;
