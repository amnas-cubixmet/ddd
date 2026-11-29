import { test, expect } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import sharp from "sharp";
import { architecturalProducts, publishedProducts } from "../src/lib/catalogue";

const entries = [
  ...publishedProducts.map(p => ({ slug: p.slug, images: p.images })),
  ...architecturalProducts.map(p => ({ slug: p.slug, images: p.images ?? [] })),
];

test("the catalogue contains exactly three distinct studio views per product", async () => {
  const root = "public/images/products/catalogue";
  const digest = new Set<string>();
  expect(entries).toHaveLength(40);
  expect((await readdir(root)).sort()).toEqual(entries.map(entry => entry.slug).sort());
  for (const { slug, images } of entries) {
    expect((await readdir(`${root}/${slug}`)).sort()).toEqual(["01.webp", "02.webp", "03.webp"]);
    expect(images.map(image => image.src)).toEqual(
      ["01", "02", "03"].map(view => `/images/products/catalogue/${slug}/${view}.webp`),
    );
    expect(new Set(images.map(image => image.label)).size).toBe(3);
    for (const image of images) {
      expect(image.alt).toContain(",");
      const bytes = await readFile(`public${image.src}`);
      digest.add(createHash("sha256").update(bytes).digest("hex"));
      const asset = await sharp(bytes).metadata();
      expect([asset.format, asset.width, asset.height]).toEqual(["webp", 1600, 1200]);
    }
  }
  expect(digest.size).toBe(120);
});

const widths = [320, 360, 375, 390, 430, 600, 768, 1024, 1280, 1440, 1920];

for (const [index, entry] of entries.entries()) {
  const architectural = index >= publishedProducts.length;
  const url = `/products/${architectural ? "architectural-lighting/" : ""}${entry.slug}`;
  test(`studio gallery and enquiry links at ${url}`, async ({ page }) => {
    const response = await page.goto(url);
    expect(response?.ok()).toBe(true);
    const gallery = page.getByRole("region", { name: "Product image slider" });
    const photo = gallery.locator(".product-gallery-image img");
    const thumbs = gallery.getByRole("group", { name: "Image gallery" }).getByRole("button");
    await expect(thumbs).toHaveCount(entry.images.length);
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), String(width)).toBe(true);
    }
    await page.setViewportSize({ width: 320, height: 720 });
    for (const [i, image] of entry.images.entries()) {
      await thumbs.nth(i).click();
      await expect(thumbs.nth(i)).toHaveAttribute("aria-pressed", "true");
      await expect(photo).toHaveAttribute("alt", image.alt);
      await expect.poll(() => photo.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
    }
    await thumbs.last().press("ArrowRight");
    await expect(thumbs.first()).toHaveAttribute("aria-pressed", "true");
    const surface = gallery.locator(".product-gallery-image");
    await surface.dispatchEvent("pointerdown", { pointerId: 1, pointerType: "touch", isPrimary: true, clientX: 230, clientY: 85 });
    await surface.dispatchEvent("pointerup", { pointerId: 1, pointerType: "touch", isPrimary: true, clientX: 70, clientY: 88 });
    await expect(thumbs.nth(1)).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Request a quote", exact: true }).first()).toHaveAttribute("href", /contact\?/);
  });
}

test("all catalogue and featured cards open the corresponding detail route", async ({ page }) => {
  const routes = ["/", "/products", "/products/infrastructure-lighting", "/products/architectural-lighting",
    ...Array.from(new Set(publishedProducts.flatMap(p => p.categories)), slug => `/products/categories/${slug}`)];
  for (const route of routes) {
    await page.goto(route);
    const cards = route === "/" ? page.getByTestId("featured-products").locator("li") : page.locator(".product-card");
    if (route === "/products") await expect(cards).toHaveCount(entries.length);
    if (route === "/") await expect(cards).toHaveCount(6);
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), route).toBe(true);
    }
    if (await cards.count() >= 2) {
      await page.setViewportSize({ width: 320, height: 720 });
      const [a, b] = await Promise.all([cards.nth(0).boundingBox(), cards.nth(1).boundingBox()]);
      expect(Math.abs(a!.y - b!.y), route).toBeLessThan(2);
    }
    if (route === "/products") {
      const hrefs = await cards.evaluateAll(nodes => nodes.map(el => el.querySelector("a")?.getAttribute("href")));
      for (const p of publishedProducts) expect(hrefs).toContain(`/products/${p.slug}`);
      for (const p of architecturalProducts) expect(hrefs).toContain(`/products/architectural-lighting/${p.slug}`);
    }
  }
});
