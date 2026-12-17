import { cache } from "react";
import { db, STATIC_MODE } from "./db";
import { STATUS } from "./constants";
import {
  staticArticles, staticAuthor, staticCalculators, staticCategories, staticConditions, staticPages,
} from "./staticData";

const published = { status: STATUS.PUBLISHED };

const cardSelect = {
  id: true, title: true, slug: true, excerpt: true, coverImageUrl: true, coverImageAlt: true, videoId: true,
  readingTimeMin: true, publishedAt: true, lastReviewedAt: true,
  author: { select: { name: true, slug: true } },
  category: { select: { name: true, slug: true } },
};

// ---- Static mode (no DATABASE_URL): answer from the built-in sample content instead of the database ----
const byNewest = (a, b) => b.publishedAt - a.publishedAt;
const matches = (a, where = {}) => Object.entries(where).every(([k, v]) => a[k] === v);
const toCard = (a) => ({
  id: a.id, title: a.title, slug: a.slug, excerpt: a.excerpt, coverImageUrl: a.coverImageUrl, coverImageAlt: a.coverImageAlt,
  videoId: a.videoId, readingTimeMin: a.readingTimeMin, publishedAt: a.publishedAt, lastReviewedAt: a.lastReviewedAt,
  author: { name: a.author.name, slug: a.author.slug }, category: { name: a.category.name, slug: a.category.slug },
});
const countFor = (key, id) => staticArticles.filter((a) => a[key] === id).length;

// Wrapped in cache() so the header, footer and page share one query per request instead of each running their own.
export const getCategories = cache(async () => {
  if (STATIC_MODE) return staticCategories;
  return db.category.findMany({ where: { isActive: true }, orderBy: { position: "asc" } });
});

export const getCategoryBySlug = async (slug) => {
  if (STATIC_MODE) return staticCategories.find((c) => c.slug === slug) || null;
  return db.category.findFirst({ where: { slug, isActive: true } });
};

// Categories with how many published articles each has.
export const getCategoriesWithCounts = async () => {
  if (STATIC_MODE) return staticCategories.map((c) => ({ ...c, _count: { articles: countFor("categoryId", c.id) } }));
  return db.category.findMany({
    where: { isActive: true },
    orderBy: { position: "asc" },
    include: { _count: { select: { articles: { where: published } } } },
  });
};

// Conditions with their category and published article count.
export const getConditionsWithCounts = async () => {
  if (STATIC_MODE) {
    return [...staticConditions]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((c) => ({ ...c, _count: { articles: countFor("conditionId", c.id) } }));
  }
  return db.condition.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    include: { category: true, _count: { select: { articles: { where: published } } } },
  });
};

export const getLatestArticles = async (take = 9, skip = 0, where = {}) => {
  if (STATIC_MODE) return staticArticles.filter((a) => matches(a, where)).sort(byNewest).slice(skip, skip + take).map(toCard);
  return db.article.findMany({
    where: { ...published, ...where },
    orderBy: { publishedAt: "desc" },
    take,
    skip,
    select: cardSelect,
  });
};

export const countArticles = async (where = {}) => {
  if (STATIC_MODE) return staticArticles.filter((a) => matches(a, where)).length;
  return db.article.count({ where: { ...published, ...where } });
};

export const getFeaturedArticles = async (take = 3) => {
  if (STATIC_MODE) {
    return staticArticles
      .filter((a) => a.isFeatured)
      .sort((a, b) => a.featuredRank - b.featuredRank || byNewest(a, b))
      .slice(0, take)
      .map(toCard);
  }
  return db.article.findMany({
    where: { ...published, isFeatured: true },
    orderBy: [{ featuredRank: "asc" }, { publishedAt: "desc" }],
    take,
    select: cardSelect,
  });
};

export const getTrendingArticles = async (take = 4) => {
  if (STATIC_MODE) return [...staticArticles].sort(byNewest).slice(0, take).map(toCard);
  return db.article.findMany({
    where: published,
    orderBy: [{ viewCount: "desc" }, { publishedAt: "desc" }],
    take,
    select: cardSelect,
  });
};

export const getArticleBySlug = async (slug) => {
  if (STATIC_MODE) return staticArticles.find((a) => a.slug === slug) || null;
  return db.article.findFirst({
    where: { slug, ...published },
    include: {
      author: { select: { name: true, slug: true, bio: true } },
      category: true,
      condition: true,
      sources: { orderBy: { position: "asc" } },
      tags: { include: { tag: true } },
    },
  });
};

export const getRelatedArticles = async (article, take = 3) => {
  if (STATIC_MODE) {
    return staticArticles
      .filter((a) => a.id !== article.id && a.categoryId === article.categoryId)
      .sort(byNewest)
      .slice(0, take)
      .map(toCard);
  }
  return db.article.findMany({
    where: { ...published, id: { not: article.id }, categoryId: article.categoryId },
    orderBy: { publishedAt: "desc" },
    take,
    select: cardSelect,
  });
};

export const getConditions = async () => {
  if (STATIC_MODE) return [...staticConditions].sort((a, b) => a.name.localeCompare(b.name));
  return db.condition.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, include: { category: true } });
};

export const getConditionBySlug = async (slug) => {
  if (STATIC_MODE) return staticConditions.find((c) => c.slug === slug) || null;
  return db.condition.findFirst({ where: { slug, isActive: true }, include: { category: true } });
};

export const getAuthorBySlug = async (slug) => {
  if (STATIC_MODE) return slug === staticAuthor.slug ? staticAuthor : null;
  return db.user.findFirst({
    where: { slug, status: "active", role: { in: ["admin", "freelancer"] } },
    select: { id: true, name: true, slug: true, bio: true },
  });
};

export const getPage = async (slug) => {
  if (STATIC_MODE) return staticPages.find((p) => p.slug === slug) || null;
  return db.page.findUnique({ where: { slug } });
};

// Static pages in a sensible reading order, for the side navigation on About, Privacy and so on.
const PAGE_ORDER = ["about", "editorial-policy", "advertising-policy", "privacy", "terms", "disclaimer", "contact"];
export async function getPages() {
  const pages = STATIC_MODE
    ? staticPages.map((p) => ({ slug: p.slug, title: p.title }))
    : await db.page.findMany({ select: { slug: true, title: true } });
  const rank = (s) => (PAGE_ORDER.includes(s) ? PAGE_ORDER.indexOf(s) : PAGE_ORDER.length);
  return pages.sort((a, b) => rank(a.slug) - rank(b.slug) || a.title.localeCompare(b.title));
}

export const getCalculators = async () => {
  if (STATIC_MODE) return staticCalculators;
  return db.calculator.findMany({ where: { isActive: true } });
};

export const getCalculatorBySlug = async (slug) => {
  if (STATIC_MODE) return staticCalculators.find((c) => c.slug === slug) || null;
  return db.calculator.findFirst({ where: { slug, isActive: true } });
};

// Everything the sitemap lists, in one call.
export async function getSitemapData() {
  if (STATIC_MODE) {
    return {
      articles: staticArticles, categories: staticCategories, conditions: staticConditions,
      tools: staticCalculators, pages: staticPages,
    };
  }
  const [articles, categories, conditions, tools, pages] = await Promise.all([
    db.article.findMany({ where: { status: "published" }, select: { slug: true, lastReviewedAt: true, publishedAt: true } }),
    db.category.findMany({ where: { isActive: true }, select: { slug: true } }),
    db.condition.findMany({ where: { isActive: true }, select: { slug: true } }),
    db.calculator.findMany({ where: { isActive: true }, select: { slug: true } }),
    db.page.findMany({ select: { slug: true, updatedAt: true } }),
  ]);
  return { articles, categories, conditions, tools, pages };
}

export async function searchArticles(q, take = 20, categorySlug = null) {
  // % and _ are wildcards in the database's text match, so they are removed rather than passed through.
  const term = (q || "").replace(/[%_]/g, " ").trim();
  if (term.length < 2) return [];
  if (STATIC_MODE) {
    const t = term.toLowerCase();
    return staticArticles
      .filter((a) => !categorySlug || a.category.slug === categorySlug)
      .filter((a) => [a.title, a.excerpt, a.body, a.category.name].some((f) => f.toLowerCase().includes(t)))
      .sort(byNewest)
      .slice(0, take)
      .map(toCard);
  }
  return db.article.findMany({
    where: {
      ...published,
      ...(categorySlug ? { category: { slug: categorySlug } } : {}),
      OR: [
        { title: { contains: term } },
        { excerpt: { contains: term } },
        { body: { contains: term } },
        { category: { name: { contains: term } } },
      ],
    },
    orderBy: { publishedAt: "desc" },
    take,
    select: cardSelect,
  });
}

// A reader's saved articles, newest first. Unpublished articles drop out of the list automatically.
export const getBookmarkedArticles = (userId) =>
  db.bookmark
    .findMany({
      where: { userId, article: { ...published } },
      orderBy: { createdAt: "desc" },
      select: { article: { select: cardSelect } },
    })
    .then((rows) => rows.map((r) => r.article));

export const isArticleBookmarked = async (userId, articleId) =>
  !!(await db.bookmark.findUnique({ where: { userId_articleId: { userId, articleId } }, select: { id: true } }));

// Published articles that have a video, newest first. Powers the /videos page.
const withVideo = { ...published, videoId: { not: null } };
export const getVideoArticles = (take = 24, skip = 0) =>
  db.article.findMany({ where: withVideo, orderBy: { publishedAt: "desc" }, take, skip, select: cardSelect });
export const countVideoArticles = () => db.article.count({ where: withVideo });
