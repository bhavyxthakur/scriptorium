/**
 * Public, read-only resume page (route /view/:resumeId, no sign-in needed).
 *
 * The API only returns resumes their owner has marked public; anything else
 * (private, deleted, bad id, network error) shows the "Resume not found" state.
 * "Download PDF" saves a PDF with clickable links (lib/pdf.js); "Print" uses
 * the browser's print dialog, where print CSS in index.css hides everything
 * except #resume-preview. On narrow screens ResumePreview shrinks the page to
 * fit instead of re-wrapping it, so phones see the same layout as the PDF.
 */
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Download, Loader2, Printer } from "lucide-react";
import toast from "react-hot-toast";
import api from "../configs/api";
import { downloadResumePdf, pdfFileName } from "../lib/pdf";
import { normalizeResume } from "../configs/resume";
import ResumePreview from "../components/resume/ResumePreview";
import Loader from "../components/ui/Loader";
import Logo from "../components/ui/Logo";
import { BRAND, DEFAULT_TITLE } from "../configs/brand";

const PublicResume = () => {
  const { resumeId } = useParams();
  const [resumeData, setResumeData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);

  const downloadPdf = async () => {
    setDownloading(true);
    try {
      await downloadResumePdf(document.getElementById("resume-preview"), pdfFileName(resumeData));
    } catch (error) {
      console.error(error);
      toast.error("Couldn't create the PDF. Try Print → Save as PDF instead.");
    } finally {
      setDownloading(false);
    }
  };

  // The tab shows whose resume this is; the cleanup restores the default
  // title when leaving (e.g. "Return home" or the "Made with" link).
  useEffect(() => {
    api
      .get("/api/resumes/public/" + resumeId)
      .then(({ data }) => {
        const resume = normalizeResume(data.resume);
        setResumeData(resume);
        document.title = `${resume.personal_info.full_name || resume.title} · Resume`;
      })
      .catch((error) => console.log(error.message))
      .finally(() => setIsLoading(false));
    return () => {
      document.title = DEFAULT_TITLE;
    };
  }, [resumeId]);

  if (isLoading) return <Loader label="Loading resume" />;

  if (!resumeData) {
    return (
      <div className="flex h-screen flex-col items-center justify-center px-5 text-center">
        <h1 className="heading text-3xl sm:text-4xl">Resume not found</h1>
        <p className="mt-3 max-w-sm text-bone-500">This resume doesn't exist, or its owner has made it private.</p>
        <Link to="/" className="btn btn-primary mt-8">
          <ArrowLeft className="size-4" /> Return home
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <header className="border-b border-ink-700/70 bg-ink-950/85 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-5 py-3">
          <Logo size="sm" />
          <div className="flex items-center gap-2">
            <button onClick={() => window.print()} className="btn btn-ghost btn-sm" aria-label="Print">
              <Printer className="size-4" />
            </button>
            <button onClick={downloadPdf} disabled={downloading} className="btn btn-primary btn-sm">
              {downloading ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />} Download PDF
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-3 py-10 sm:px-5 print:p-0">
        <ResumePreview
          data={resumeData}
          template={resumeData.template}
          accentColor={resumeData.accent_color}
          fontFamily={resumeData.font_family}
        />
        <p className="mt-8 text-center text-xs text-bone-700 print:hidden">
          Made with <Link to="/" className="text-bone-300 hover:text-bone-50">{BRAND.name}</Link>
        </p>
      </main>
    </div>
  );
};

export default PublicResume;
