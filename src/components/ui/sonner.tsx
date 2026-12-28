import { useTheme } from "next-themes";
import { Toaster as Sonner, toast } from "sonner";
import { useIsDesktop } from "@/hooks/use-mobile";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme();
  // Desktop popups hang on chains (index.css, plate-toast), so they need room above and between.
  // Tablets keep the plain popup unless a popup asks for the plate itself (className "plate-toast").
  const isDesktop = useIsDesktop();

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      position="top-right"
      offset={isDesktop ? 58 : undefined}
      gap={isDesktop ? 24 : undefined}
      className="toaster group"
      toastOptions={{
        classNames: {
          toast:
            `${isDesktop ? "plate-toast " : ""}group toast group-[.toaster]:bg-background group-[.toaster]:text-foreground group-[.toaster]:border-border group-[.toaster]:shadow-lg`,
          description: "group-[.toast]:text-muted-foreground",
          actionButton: "group-[.toast]:bg-primary group-[.toast]:text-primary-foreground",
          cancelButton: "group-[.toast]:bg-muted group-[.toast]:text-muted-foreground",
        },
      }}
      {...props}
    />
  );
};

export { Toaster, toast };
