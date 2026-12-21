import { factories } from '@strapi/strapi';

const UID = 'api::expense.expense';

// Only these fields are accepted from the app. "owner" is set by the server.
function pickFields(body: any) {
  const out: any = {};
  for (const key of ['title', 'amount', 'category', 'date', 'note']) {
    if (body?.[key] !== undefined) out[key] = body[key];
  }
  return out;
}

// Finds an expense only if it belongs to this user
function findOwn(documentId: string, userId: string) {
  return strapi.documents(UID).findFirst({
    filters: { documentId, owner: { documentId: userId } } as any,
  });
}

export default factories.createCoreController(UID, ({ strapi }) => ({
  async find(ctx: any) {
    const user = ctx.state.user;
    if (!user) return ctx.unauthorized();

    await this.validateQuery(ctx);
    const query: any = await this.sanitizeQuery(ctx);

    const page = Math.max(1, Number(query.pagination?.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pagination?.pageSize) || 25));
    const filters: any = {
      $and: [query.filters ?? {}, { owner: { documentId: user.documentId } }],
    };

    const results = await strapi.documents(UID).findMany({
      filters,
      sort: query.sort ?? 'date:desc',
      start: (page - 1) * pageSize,
      limit: pageSize,
    });
    const total = await strapi.documents(UID).count({ filters });

    const data = await this.sanitizeOutput(results, ctx);
    return this.transformResponse(data, {
      pagination: { page, pageSize, pageCount: Math.ceil(total / pageSize), total },
    });
  },

  async findOne(ctx: any) {
    const user = ctx.state.user;
    if (!user) return ctx.unauthorized();

    const found = await findOwn(ctx.params.id, user.documentId);
    if (!found) return ctx.notFound();

    return this.transformResponse(await this.sanitizeOutput(found, ctx));
  },

  async create(ctx: any) {
    const user = ctx.state.user;
    if (!user) return ctx.unauthorized();

    const body = ctx.request.body?.data;
    if (!body) return ctx.badRequest('Missing "data" in the request body');

    const created = await strapi.documents(UID).create({
      data: { ...pickFields(body), owner: user.documentId } as any,
    });

    ctx.status = 201;
    return this.transformResponse(await this.sanitizeOutput(created, ctx));
  },

  async update(ctx: any) {
    const user = ctx.state.user;
    if (!user) return ctx.unauthorized();

    const body = ctx.request.body?.data;
    if (!body) return ctx.badRequest('Missing "data" in the request body');
    if (!(await findOwn(ctx.params.id, user.documentId))) return ctx.notFound();

    const updated = await strapi.documents(UID).update({
      documentId: ctx.params.id,
      data: pickFields(body),
    });

    return this.transformResponse(await this.sanitizeOutput(updated, ctx));
  },

  async delete(ctx: any) {
    const user = ctx.state.user;
    if (!user) return ctx.unauthorized();
    if (!(await findOwn(ctx.params.id, user.documentId))) return ctx.notFound();

    await strapi.documents(UID).delete({ documentId: ctx.params.id });
    ctx.status = 204;
  },
}));