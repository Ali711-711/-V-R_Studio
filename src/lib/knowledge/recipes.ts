import type { Recipe } from "@/types/studio";

// Static video-only -vf graphs. They are exercised against a lavfi source in tests.
export const RECIPES: Recipe[] = [
  { id: "contrast", name: "Soft contrast grade", filter: "eq=contrast=1.08:saturation=0.92:gamma=1.03" },
  { id: "cool", name: "Cool shadows", filter: "colorbalance=rs=-0.06:bs=0.12:bm=0.04" },
  {
    id: "ramp",
    name: "Speed ramp · 1× to 2× over two seconds",
    filter:
      "setpts='if(lt(T-STARTT,2),((T-STARTT)-pow(T-STARTT,2)/8)/TB,(1.5+(T-STARTT-2)/2)/TB)',fps=30",
  },
  { id: "fade", name: "Opening fade · 400 ms", filter: "fade=t=in:st=0:d=0.4" },
];
