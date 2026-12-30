import * as React from "react";

const MOBILE_BREAKPOINT = 768;

/**
 * A page that picks laptop vs phone/tablet once at load (Add Lead) sets it here, so the layout
 * and screen checks inside it keep that choice when the window is resized instead of switching
 * the header alone. null everywhere else: the live width decides.
 */
export const DesktopLockContext = React.createContext<boolean | null>(null);

export function useIsMobile() {
  const desktopLock = React.useContext(DesktopLockContext);
  const [isMobile, setIsMobile] = React.useState<boolean | undefined>(undefined);

  React.useEffect(() => {
    const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`);
    const onChange = () => {
      setIsMobile(window.innerWidth < MOBILE_BREAKPOINT);
    };
    mql.addEventListener("change", onChange);
    setIsMobile(window.innerWidth < MOBILE_BREAKPOINT);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  return desktopLock === true ? false : !!isMobile;
}

const DESKTOP_QUERY = "(min-width: 1024px)";

/** Laptop and desktop screens. Phones and tablets keep the earlier designs. */
export const isDesktopScreen = () => window.matchMedia(DESKTOP_QUERY).matches;

export function useIsDesktop() {
  const desktopLock = React.useContext(DesktopLockContext);
  const [isDesktop, setIsDesktop] = React.useState(isDesktopScreen);

  React.useEffect(() => {
    const mql = window.matchMedia(DESKTOP_QUERY);
    const onChange = () => setIsDesktop(mql.matches);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  return desktopLock ?? isDesktop;
}

const TABLET_QUERY = "(min-width: 768px) and (max-width: 1023px)";

/** Tablets: wider than a phone, narrower than a laptop. */
export function useIsTablet() {
  const [isTablet, setIsTablet] = React.useState(() => window.matchMedia(TABLET_QUERY).matches);

  React.useEffect(() => {
    const mql = window.matchMedia(TABLET_QUERY);
    const onChange = () => setIsTablet(mql.matches);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  return isTablet;
}

// The desktop design is drawn on a 1440 x 1000 frame. This is how much that frame is scaled to fit
// the window, so the dashboard and the top bar of every other page come out the same size.
export const DESIGN_W = 1440;
export const DESIGN_H = 1000;
export const designScale = (w: number, h: number) => Math.min(w / DESIGN_W, h / DESIGN_H);

export function useDesignScale() {
  const [scale, setScale] = React.useState(() => designScale(window.innerWidth, window.innerHeight));
  React.useEffect(() => {
    const update = () => setScale(designScale(window.innerWidth, window.innerHeight));
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return scale;
}
