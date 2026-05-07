import { Router, type IRouter } from "express";
import QRCode from "qrcode";

const router: IRouter = Router();

router.get("/admin/qr/:branch/:table", async (req, res): Promise<void> => {
  const { branch, table } = req.params;
  const domain = process.env.REPLIT_DEV_DOMAIN
    ? `https://${process.env.REPLIT_DEV_DOMAIN}`
    : "https://localhost";
  const url = `${domain}/encuesta?branch=${encodeURIComponent(branch)}&table=${encodeURIComponent(table)}`;

  const png = await QRCode.toBuffer(url, { type: "png", width: 300, margin: 2 });
  res.setHeader("Content-Type", "image/png");
  res.send(png);
});

export default router;
