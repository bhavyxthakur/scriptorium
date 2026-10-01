/**
 * Public landing page (route "/"). Composes the marketing sections in page
 * order; each section owns its own content. The hero is the shadcn-style
 * component in components/ui/animated-hero.jsx; the rest live in
 * components/home/.
 */
import { Hero } from "@/components/ui/animated-hero";
import SiteNav from "../components/home/SiteNav";
import ProductPreview from "../components/home/ProductPreview";
import HowItWorks from "../components/home/HowItWorks";
import Features from "../components/home/Features";
import EnhancerSpotlight from "../components/home/EnhancerSpotlight";
import TemplatesShowcase from "../components/home/TemplatesShowcase";
import WorkspaceShowcase from "../components/home/WorkspaceShowcase";
import CallToAction from "../components/home/CallToAction";
import Footer from "../components/home/Footer";

const Home = () => {
  return (
    <div>
      <SiteNav />
      <main>
        <Hero />
        <ProductPreview />
        <HowItWorks />
        <Features />
        <EnhancerSpotlight />
        <TemplatesShowcase />
        <WorkspaceShowcase />
        <CallToAction />
      </main>
      <Footer />
    </div>
  );
};

export default Home;
