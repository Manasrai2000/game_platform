import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { languagesRepository } from "./languages-repository";
import { BadRequestError, ConflictError, NotFoundError } from "../../../core/errors/app-error";

const createLanguageSchema = z.object({
  name: z.string().min(1, "Language name is required").max(80),
  code: z
    .string()
    .min(1, "Language code is required")
    .max(32)
    .regex(/^[a-zA-Z0-9_-]+$/, "Code may only contain letters, numbers, - and _"),
  displayOrder: z.coerce.number().int().optional(),
  isActive: z.boolean().optional(),
});

const updateLanguageSchema = z.object({
  name: z.string().min(1).max(80).optional(),
  code: z
    .string()
    .min(1)
    .max(32)
    .regex(/^[a-zA-Z0-9_-]+$/, "Code may only contain letters, numbers, - and _")
    .optional(),
  displayOrder: z.coerce.number().int().optional(),
  isActive: z.boolean().optional(),
});

const reorderSchema = z.object({
  items: z.array(
    z.object({
      id: z.coerce.number().int().positive(),
      displayOrder: z.coerce.number().int(),
    })
  ),
});

function formatLanguage(row: {
  id: number;
  name: string;
  code: string;
  display_order: number;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}) {
  return {
    id: row.id,
    name: row.name,
    code: row.code,
    displayOrder: row.display_order,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class LanguagesController {
  async getActiveLanguages(req: Request, res: Response, next: NextFunction) {
    try {
      const list = await languagesRepository.listActive();
      res.json({
        success: true,
        data: { languages: list.map(formatLanguage) },
      });
    } catch (error) {
      next(error);
    }
  }

  async getAllLanguages(req: Request, res: Response, next: NextFunction) {
    try {
      const list = await languagesRepository.listAll();
      res.json({
        success: true,
        data: { languages: list.map(formatLanguage) },
      });
    } catch (error) {
      next(error);
    }
  }

  async createLanguage(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = createLanguageSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new BadRequestError(parsed.error.issues[0]?.message || "Invalid language data");
      }

      const codeNormalized = parsed.data.code.trim().toLowerCase();
      const existing = await languagesRepository.findByCode(codeNormalized);
      if (existing) {
        throw new ConflictError(`Language code '${codeNormalized}' already exists.`);
      }

      const created = await languagesRepository.create({
        name: parsed.data.name,
        code: codeNormalized,
        display_order: parsed.data.displayOrder,
        is_active: parsed.data.isActive,
      });

      res.status(201).json({
        success: true,
        message: "Language created",
        data: { language: formatLanguage(created) },
      });
    } catch (error) {
      next(error);
    }
  }

  async updateLanguage(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      if (!id || Number.isNaN(id)) {
        throw new BadRequestError("Invalid language ID");
      }

      const existing = await languagesRepository.findById(id);
      if (!existing) {
        throw new NotFoundError("Language not found");
      }

      const parsed = updateLanguageSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new BadRequestError(parsed.error.issues[0]?.message || "Invalid update payload");
      }

      if (parsed.data.code) {
        const nextCode = parsed.data.code.trim().toLowerCase();
        const codeCollision = await languagesRepository.findByCode(nextCode);
        if (codeCollision && codeCollision.id !== id) {
          throw new ConflictError(`Language code '${nextCode}' is already in use.`);
        }
      }

      const updated = await languagesRepository.update(id, {
        name: parsed.data.name,
        code: parsed.data.code,
        display_order: parsed.data.displayOrder,
        is_active: parsed.data.isActive,
      });

      res.json({
        success: true,
        message: "Language updated",
        data: { language: updated ? formatLanguage(updated) : null },
      });
    } catch (error) {
      next(error);
    }
  }

  async deleteLanguage(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      if (!id || Number.isNaN(id)) {
        throw new BadRequestError("Invalid language ID");
      }

      const existing = await languagesRepository.findById(id);
      if (!existing) {
        throw new NotFoundError("Language not found");
      }

      await languagesRepository.delete(id);
      res.json({
        success: true,
        message: "Language deleted",
      });
    } catch (error) {
      next(error);
    }
  }

  async reorderLanguages(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = reorderSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new BadRequestError("Invalid reorder payload");
      }

      const list = await languagesRepository.reorder(
        parsed.data.items.map((i) => ({ id: i.id, display_order: i.displayOrder }))
      );

      res.json({
        success: true,
        message: "Languages reordered",
        data: { languages: list.map(formatLanguage) },
      });
    } catch (error) {
      next(error);
    }
  }
}

export const languagesController = new LanguagesController();
