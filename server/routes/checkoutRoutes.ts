import { Router } from "express";
import { z } from "zod";
import { BempaggoCheckoutService } from "../services/bempaggoCheckoutService";

const validateSchema = z.object({
  validateUrl: z.string().url(),
  cres: z.string().min(1),
});

export function createCheckoutRouter(service: BempaggoCheckoutService): Router {
  const router = Router();

  router.post("/authorize-3ds", async (request, response) => {
    try {
      const apiResponse = await service.authorizeWithThreeDSecure(request.body as Record<string, unknown>);
      response.status(apiResponse.status).json({
        ...((apiResponse.body as Record<string, unknown> | null) ?? {}),
        location: apiResponse.location,
        challengeLink: apiResponse.challengeLink,
      });
    } catch (error) {
      response.status(500).json({ message: "Falha ao autorizar 3DS", detail: String(error) });
    }
  });

  router.post("/validate-3ds", async (request, response) => {
    try {
      const parsed = validateSchema.parse(request.body);
      const apiResponse = await service.validateThreeDSecure(parsed.validateUrl, parsed.cres);
      response.status(apiResponse.status).json(apiResponse.body ?? {});
    } catch (error) {
      response.status(400).json({ message: "Payload inválido para validar 3DS", detail: String(error) });
    }
  });

  router.get("/charges/by-location", async (request, response) => {
    const location = request.query.location;
    if (typeof location !== "string" || !location) {
      response.status(400).json({ message: "Query param 'location' é obrigatório." });
      return;
    }
    try {
      const apiResponse = await service.getChargeByLocation(location);
      response.status(apiResponse.status).json(apiResponse.body ?? {});
    } catch (error) {
      response.status(500).json({ message: "Falha ao buscar charge por Location", detail: String(error) });
    }
  });

  return router;
}
