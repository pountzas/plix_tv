import { AppsSection } from "@/components/apps-section";
import { DownloadSection } from "@/components/download-section";
import { FeaturesSection } from "@/components/features-section";
import { HeroSection } from "@/components/hero-section";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { getDownloads } from "@/lib/get-downloads";

export default async function HomePage() {
  const downloads = await getDownloads();

  return (
    <>
      <SiteNav />
      <main>
        <HeroSection />
        <FeaturesSection />
        <AppsSection />
        <DownloadSection downloads={downloads} />
      </main>
      <SiteFooter />
    </>
  );
}