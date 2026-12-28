import newCarArt from "@/assets/home/card_new_car.webp";
import usedCarArt from "@/assets/home/card_used_car.webp";
import commercialArt from "@/assets/home/card_commercial.webp";
import tractorArt from "@/assets/home/card_tractor.webp";
import constructionArt from "@/assets/home/card_construction.webp";

export type RideType = {
  title: string;
  tagline: string;
  /** The product's brand hue; the card is a pastel of it. */
  color: string;
  art: string;
  /** Not offered yet: a tap only says "coming soon". */
  comingSoon?: boolean;
};

// Same products, wording and colours as Flutter Connect-2 `RideType.all`.
export const RIDE_TYPES: RideType[] = [
  { title: "New Car", tagline: "Drive your dream car", color: "#23B8B6", art: newCarArt },
  { title: "Used Car", tagline: "Buy it pre-owned", color: "#F38560", art: usedCarArt },
  { title: "Commercial Vehicle", tagline: "Grow your business", color: "#8D3B47", art: commercialArt, comingSoon: true },
  { title: "Tractor", tagline: "Power your farm", color: "#5DAE6B", art: tractorArt, comingSoon: true },
  { title: "Construction Eqp.", tagline: "Build bigger", color: "#F0B442", art: constructionArt, comingSoon: true },
];
