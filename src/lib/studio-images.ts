import type { ProductImage } from "./catalogue";
import manifest from "../../data/product-image-manifest.json";

const views = new Map(
  manifest.products
    .filter(product => product.completionStatus === "complete")
    .map(product => [product.slug, product.targetPaths]),
);
const architecturalLabels = ["Optical face", "Side profile", "Mounting view"];
const photographedLabels = ["Catalogue front view", "Side profile", "Mounting view", "Retouched source photograph"];

const alternateLabels: Record<string, string[]> = {
  "magnetic-track-light": ["Optical face", "Head-on optical view", "Track and mounting view"],
  "pendant-light": ["Optical face", "Low three-quarter view", "Overhead mounting view"],
  "linear-light": ["Optical face", "Side profile", "Alternate three-quarter view"],
  "profile-light": ["Optical face", "Side profile", "Channel cross-section"],
};

export function studioImages(slug: string, name: string, architectural: boolean): ProductImage[] {
  const labels = alternateLabels[slug] ?? (architectural ? architecturalLabels : photographedLabels);
  return (views.get(slug) ?? []).map((path, index) => ({
    src: path.replace(/^public\//, "/"),
    alt: `${name}, ${labels[index].toLowerCase()} (representative image)`,
    label: labels[index],
    representative: true,
  }));
}
