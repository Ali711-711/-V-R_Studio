import React from "react";
import { staticFile, getRemotionEnvironment, useDelayRender } from "remotion";

// Share the font files between the player and the isolated render bundle.
export function Fonts() {
  const { delayRender, continueRender, cancelRender } = useDelayRender();
  const [handle] = React.useState(() => delayRender("Loading bilingual fonts"));
  React.useEffect(() => {
    let active = true;
    Promise.all(
      ["Cairo", "Tajawal"].flatMap((family) =>
        ["arabic", "latin"].map(async (subset) => {
          const file = "fonts/" + family.toLowerCase() + "-" + subset + ".woff2";
          const url = getRemotionEnvironment().isRendering ? staticFile(file) : "/" + file;
          const font = new FontFace(family, "url(" + JSON.stringify(url) + ")", {
            weight: family === "Cairo" ? "200 1000" : "700",
          });
          document.fonts.add(await font.load());
        }),
      ),
    ).then(
      () => {
        if (active) continueRender(handle);
      },
      (e) => {
        if (active) cancelRender(e);
      },
    );
    return () => {
      active = false;
    };
  }, [handle, continueRender, cancelRender]);
  return null;
}
