import { asc, eq, sql } from "drizzle-orm";
import { db } from "../../../core/database/connection";
import { languages, LanguageModel, NewLanguageModel } from "../../../core/database/schema/languages";

const DEFAULT_LANGUAGES: Array<{ name: string; code: string; display_order: number }> = [
  { name: "English", code: "en", display_order: 1 },
  { name: "Hindi", code: "hi", display_order: 2 },
];

export class LanguagesRepository {
  private seededPromise: Promise<void> | null = null;

  async ensureSeeded(): Promise<void> {
    if (!this.seededPromise) {
      this.seededPromise = (async () => {
        const [{ count }] = await db
          .select({ count: sql<number>`count(*)` })
          .from(languages);

        if (Number(count) === 0) {
          for (const lang of DEFAULT_LANGUAGES) {
            await db
              .insert(languages)
              .values({
                name: lang.name,
                code: lang.code,
                display_order: lang.display_order,
                is_active: true,
              })
              .onDuplicateKeyUpdate({ set: { name: lang.name } });
          }
        }
      })().catch((err) => {
        this.seededPromise = null;
        throw err;
      });
    }
    return this.seededPromise;
  }

  async listActive(): Promise<LanguageModel[]> {
    await this.ensureSeeded();
    return db
      .select()
      .from(languages)
      .where(eq(languages.is_active, true))
      .orderBy(asc(languages.display_order), asc(languages.id));
  }

  async listAll(): Promise<LanguageModel[]> {
    await this.ensureSeeded();
    return db
      .select()
      .from(languages)
      .orderBy(asc(languages.display_order), asc(languages.id));
  }

  async findById(id: number): Promise<LanguageModel | null> {
    await this.ensureSeeded();
    const [row] = await db.select().from(languages).where(eq(languages.id, id)).limit(1);
    return row ?? null;
  }

  async findByCode(code: string): Promise<LanguageModel | null> {
    await this.ensureSeeded();
    const normalized = code.trim().toLowerCase();
    const [row] = await db
      .select()
      .from(languages)
      .where(eq(languages.code, normalized))
      .limit(1);
    return row ?? null;
  }

  async create(data: {
    name: string;
    code: string;
    display_order?: number;
    is_active?: boolean;
  }): Promise<LanguageModel> {
    await this.ensureSeeded();

    let order = data.display_order;
    if (order === undefined) {
      const existing = await this.listAll();
      const maxOrder = existing.reduce((acc, item) => Math.max(acc, item.display_order), 0);
      order = maxOrder + 1;
    }

    const payload: NewLanguageModel = {
      name: data.name.trim(),
      code: data.code.trim().toLowerCase(),
      display_order: order,
      is_active: data.is_active ?? true,
    };

    const [result] = await db.insert(languages).values(payload);
    const created = await this.findById(result.insertId);
    if (!created) throw new Error("Failed to create language");
    return created;
  }

  async update(
    id: number,
    data: Partial<{ name: string; code: string; display_order: number; is_active: boolean }>
  ): Promise<LanguageModel | null> {
    await this.ensureSeeded();
    const updates: Record<string, unknown> = {};
    if (data.name !== undefined) updates.name = data.name.trim();
    if (data.code !== undefined) updates.code = data.code.trim().toLowerCase();
    if (data.display_order !== undefined) updates.display_order = data.display_order;
    if (data.is_active !== undefined) updates.is_active = data.is_active;

    if (Object.keys(updates).length > 0) {
      await db.update(languages).set(updates).where(eq(languages.id, id));
    }
    return this.findById(id);
  }

  async delete(id: number): Promise<void> {
    await db.delete(languages).where(eq(languages.id, id));
  }

  async reorder(items: Array<{ id: number; display_order: number }>): Promise<LanguageModel[]> {
    await db.transaction(async (tx) => {
      for (const item of items) {
        await tx
          .update(languages)
          .set({ display_order: item.display_order })
          .where(eq(languages.id, item.id));
      }
    });
    return this.listAll();
  }
}

export const languagesRepository = new LanguagesRepository();
