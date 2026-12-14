import React, { Suspense, lazy } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

import { BrowserRouter, Routes, Route } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { ThemeProvider } from "@/components/theme-provider";
import { AuthProvider } from "@/hooks/use-auth";
import { CSPHeaders } from "@/components/security/csp-headers";
import { ErrorBoundary } from "@/components/error/error-boundary";
import { OptimizedCoreWebVitals } from "@/components/performance/optimized-core-web-vitals";
import { TranslationProvider } from "@/contexts/TranslationContext";
import { TranslationLoader } from "@/components/public/translation-loader";
import { CookieConsent } from "@/components/public/cookie-consent";
import { AdSenseSPAHandler } from "@/components/ads/adsense-spa-handler";
import { GARouteTracker } from "@/components/analytics/ga-route-tracker";
import { LoadingScreen } from "@/components/public/loading-screen";



// Lazy load all pages for better performance
const NewsHomepage = lazy(() => import("./pages/NewsHomepage"));
const ArticlePage = lazy(() => import("./pages/ArticlePage"));
const CategoryPage = lazy(() => import("./pages/CategoryPage"));
const RSSFeed = lazy(() => import("./pages/RSSFeed"));
const SitemapXML = lazy(() => import("./pages/SitemapXML"));
const NewsSitemapXML = lazy(() => import("./pages/NewsSitemapXML"));
const ToolsSitemapXML = lazy(() => import("./pages/ToolsSitemapXML"));
const NotFound = lazy(() => import("./pages/NotFound"));
const AboutUs = lazy(() => import("./pages/AboutUs"));
const Contact = lazy(() => import("./pages/Contact"));
const EditorialGuidelines = lazy(() => import("./pages/EditorialGuidelines"));
const SubscriptionPage = lazy(() => import("./pages/SubscriptionPage"));
const SubscriptionSuccess = lazy(() => import("./pages/SubscriptionSuccess"));
const SubscriptionCanceled = lazy(() => import("./pages/SubscriptionCanceled"));
const Auth = lazy(() => import("./pages/Auth"));
const AdminLogin = lazy(() => import("./pages/AdminLogin"));
const AdminLayout = lazy(() => import("./pages/AdminLayout"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const AdminArticles = lazy(() => import("./pages/AdminArticles"));
const AdminNewArticle = lazy(() => import("./pages/AdminNewArticle"));
const AdminEditArticle = lazy(() => import("./pages/AdminEditArticle"));
const AdminEngagement = lazy(() => import("./pages/AdminEngagement"));
const AdminSettings = lazy(() => import("./pages/AdminSettings"));
const AdminExams = lazy(() => import("./pages/AdminExams"));
const NewsletterPreferencesPage = lazy(() => import("./pages/NewsletterPreferences"));
const PrivacyPolicy = lazy(() => import("./pages/PrivacyPolicy"));
const TermsOfService = lazy(() => import("./pages/TermsOfService"));
const CookiePolicy = lazy(() => import("./pages/CookiePolicy"));
const Disclaimer = lazy(() => import("./pages/Disclaimer"));
const WebsiteAudit = lazy(() => import("./pages/WebsiteAudit"));
const AuditReport = lazy(() => import("./pages/AuditReport"));
const GovernmentExams = lazy(() => import("@/pages/GovernmentExams"));
const KnowledgeHome = lazy(() => import("@/pages/KnowledgeHome"));
const KnowledgeExam = lazy(() => import("@/pages/KnowledgeExam"));
const KnowledgeChapter = lazy(() => import("@/pages/KnowledgeChapter"));
const KnowledgeConcept = lazy(() => import("@/pages/KnowledgeConcept"));
const KnowledgeQuestion = lazy(() => import("@/pages/KnowledgeQuestion"));
const GovernmentExamPapers = lazy(() => import("@/pages/GovernmentExamPapers"));
const Tools = lazy(() => import("./pages/Tools"));
const PdfTools = lazy(() => import("./pages/tools/PdfTools"));
const ImageTools = lazy(() => import("./pages/tools/ImageTools"));
const AdminExamPapers = lazy(() => import("@/pages/AdminExamPapers"));
const AdminCorpus = lazy(() => import("@/pages/AdminCorpus"));

const PreviousYearPapers = lazy(() => import("@/pages/PreviousYearPapers"));
const ExamPaperDetail = lazy(() => import("@/pages/ExamPaperDetail"));
const ComingSoon = lazy(() => import("@/pages/ComingSoon"));
const AdmitCards = lazy(() => import("@/pages/AdmitCards"));
const AdminAdmitCards = lazy(() => import("@/pages/AdminAdmitCards"));
const AdminNewAdmitCard = lazy(() => import("@/pages/AdminNewAdmitCard"));
const AdminCricketMatches = lazy(() => import("@/pages/AdminCricketMatches"));
const AdminVideos = lazy(() => import("@/pages/AdminVideos"));
const AdminWebStories = lazy(() => import("@/pages/AdminWebStories"));
const AdminNewWebStory = lazy(() => import("@/pages/AdminNewWebStory"));
const AdminEditWebStory = lazy(() => import("@/pages/AdminEditWebStory"));
const WebStoryIndex = lazy(() => import("@/pages/WebStoryIndex"));
const WebStoryPage = lazy(() => import("@/pages/WebStoryPage"));
const WebStoryPreview = lazy(() => import("@/pages/WebStoryPreview"));
const JpgToPdf = lazy(() => import("@/pages/tools/JpgToPdf"));
const MergePdf = lazy(() => import("@/pages/tools/MergePdf"));
const SplitPdf = lazy(() => import("@/pages/tools/SplitPdf"));
const CompressPdf = lazy(() => import("@/pages/tools/CompressPdf"));
const PdfToWord = lazy(() => import("@/pages/tools/PdfToWord"));
const WordToPdf = lazy(() => import("@/pages/tools/WordToPdf"));
const ExcelToPdf = lazy(() => import("@/pages/tools/ExcelToPdf"));
const JpgToPng = lazy(() => import("@/pages/tools/JpgToPng"));
const PngToJpg = lazy(() => import("@/pages/tools/PngToJpg"));
const CalculatorsHub = lazy(() => import("@/pages/tools/calculators/CalculatorsHub"));
const PayrollCalculatorsHub = lazy(() => import("@/pages/tools/calculators/PayrollCalculatorsHub"));
const OvertimePayCalculator = lazy(() => import("@/pages/tools/calculators/OvertimePayCalculator"));
const HourlyPaycheckCalculator = lazy(() => import("@/pages/tools/calculators/HourlyPaycheckCalculator"));
const SalaryToHourlyCalculator = lazy(() => import("@/pages/tools/calculators/SalaryToHourlyCalculator"));
const FreelanceRateCalculator = lazy(() => import("@/pages/tools/calculators/FreelanceRateCalculator"));
const StudentCalculatorsHub = lazy(() => import("@/pages/tools/calculators/StudentCalculatorsHub"));
const GpaCalculator = lazy(() => import("@/pages/tools/calculators/GpaCalculator"));
const HighSchoolGpaCalculator = lazy(() => import("@/pages/tools/calculators/HighSchoolGpaCalculator"));
const FinalGradeCalculator = lazy(() => import("@/pages/tools/calculators/FinalGradeCalculator"));
const SemesterGradeCalculator = lazy(() => import("@/pages/tools/calculators/SemesterGradeCalculator"));
const WeightedGradeCalculator = lazy(() => import("@/pages/tools/calculators/WeightedGradeCalculator"));
const ImageCompressor = lazy(() => import("@/pages/tools/ImageCompressor"));
const ImageResizer = lazy(() => import("@/pages/tools/ImageResizer"));
const ImageCropper = lazy(() => import("@/pages/tools/ImageCropper"));
const ConvertToWebp = lazy(() => import("@/pages/tools/ConvertToWebp"));
const PdfToExcel = lazy(() => import("@/pages/tools/PdfToExcel"));
const PdfToPpt = lazy(() => import("@/pages/tools/PdfToPpt"));
const PptToPdf = lazy(() => import("@/pages/tools/PptToPdf"));
const PdfToJpg = lazy(() => import("@/pages/tools/PdfToJpg"));
const PdfWatermark = lazy(() => import("@/pages/tools/PdfWatermark"));
const AtsResumeChecker = lazy(() => import("@/pages/tools/AtsResumeChecker"));
const ExamAgeCalculator = lazy(() => import("@/pages/tools/calculators/ExamAgeCalculator"));
const ToolsAuditReport = lazy(() => import("@/pages/ToolsAuditReport"));
const AdminIndexingDashboard = lazy(() => import("@/pages/AdminIndexingDashboard"));
const AdminSEOAudit = lazy(() => import("@/pages/AdminSEOAudit"));
const AdminPerformanceInsights = lazy(() => import("@/pages/AdminPerformanceInsights"));
const PrivateJobs = lazy(() => import("@/pages/PrivateJobs"));
const JobDetailPage = lazy(() => import("@/pages/JobDetailPage"));
const AdminJobs = lazy(() => import("@/pages/AdminJobs"));
const AdminJobForm = lazy(() => import("@/pages/AdminJobForm"));
const AuthorPage = lazy(() => import("@/pages/AuthorPage"));
const Web3ForIndia = lazy(() => import("@/pages/Web3ForIndia"));
const Web3Layout = lazy(() => import("@/layouts/Web3Layout"));
const ExamBriefsLayout = lazy(() => import("@/layouts/ExamBriefsLayout"));
const ExamBriefsHome = lazy(() => import("@/pages/exambriefs/ExamBriefsHome"));
const ExamCategoryPage = lazy(() => import("@/pages/exambriefs/ExamCategoryPage"));
const ExamHubPage = lazy(() => import("@/pages/exambriefs/ExamHubPage"));
const ExamPapersPage = lazy(() => import("@/pages/exambriefs/ExamPapersPage"));
const ExamMockPage = lazy(() => import("@/pages/exambriefs/ExamMockPage"));
const ExamPaperDetailPage = lazy(() => import("@/pages/exambriefs/ExamPaperDetailPage"));
const ExamPracticePage = lazy(() => import("@/pages/exambriefs/ExamPracticePage"));
const ExamResultPage = lazy(() => import("@/pages/exambriefs/ExamResultPage"));
const ExamDashboardPage = lazy(() => import("@/pages/exambriefs/ExamDashboardPage"));
const AIExamHubWorkspace = lazy(() => import("@/pages/aiexamhub/AIExamHubWorkspace"));
const AdminExamBriefs = lazy(() => import("@/pages/AdminExamBriefs"));
const AdminExamBriefsFoundation = lazy(() => import("@/pages/AdminExamBriefsFoundation"));
const StudentsHub = lazy(() => import("@/pages/students/StudentsHub"));
const StudentsClassPage = lazy(() => import("@/pages/students/ClassPage"));
const EventsHub = lazy(() => import("@/pages/events/EventsHub"));
const GlobalEventTopicPage = lazy(() => import("@/pages/events/GlobalEventTopicPage"));
const GlobalEventRoute = lazy(() => import("@/pages/events/GlobalEventRoute"));
const HackathonsHub = lazy(() => import("@/pages/hackathons/HackathonsHub"));
const HackathonLandingPage = lazy(() => import("@/pages/hackathons/HackathonLandingPage"));
const HackathonDetailPage = lazy(() => import("@/pages/hackathons/HackathonDetailPage"));
const AdminSchoolResources = lazy(() => import("@/pages/AdminSchoolResources"));
const AdminAffiliateProducts = lazy(() => import("@/pages/AdminAffiliateProducts"));

const Web3CategoryPage = lazy(() => import("@/pages/Web3CategoryPage"));
const Web3ArticlePage = lazy(() => import("@/pages/Web3ArticlePage"));
const Web3AboutPage = lazy(() => import("@/pages/Web3AboutPage"));
const Web3Dashboard = lazy(() => import("@/pages/Web3Dashboard"));
const Web3LearningPathDetail = lazy(() => import("@/pages/Web3LearningPathDetail"));
const Web3SitemapXML = lazy(() => import("@/pages/Web3SitemapXML"));
const Web3CertificateVerify = lazy(() => import("@/pages/Web3CertificateVerify"));
const Web3CodePlayground = lazy(() => import("@/pages/Web3CodePlayground"));
const Web3SnippetPage = lazy(() => import("@/pages/Web3SnippetPage"));

// UPSCBriefs - UPSC Preparation Section
const UPSCLayout = lazy(() => import("@/layouts/UPSCLayout"));
const UPSCBriefs = lazy(() => import("@/pages/UPSCBriefs"));
const UPSCCategoryPage = lazy(() => import("@/pages/UPSCCategoryPage"));
const UPSCArticlePage = lazy(() => import("@/pages/UPSCArticlePage"));
const UPSCAboutPage = lazy(() => import("@/pages/UPSCAboutPage"));
const UPSCPrelimsPage = lazy(() => import("@/pages/UPSCPrelimsPage"));
const UPSCMainsPage = lazy(() => import("@/pages/UPSCMainsPage"));
const UPSCCurrentAffairsPage = lazy(() => import("@/pages/UPSCCurrentAffairsPage"));
const UPSCPracticePage = lazy(() => import("@/pages/UPSCPracticePage"));
const UPSCFlashcardsPage = lazy(() => import("@/pages/UPSCFlashcardsPage"));
const UPSCResourcesPage = lazy(() => import("@/pages/UPSCResourcesPage"));
const UPSCOptionalPage = lazy(() => import("@/pages/UPSCOptionalPage"));
const UPSCContactPage = lazy(() => import("@/pages/UPSCContactPage"));
const UPSCQuizPage = lazy(() => import("@/pages/UPSCQuizPage"));
const UPSCDashboardPage = lazy(() => import("@/pages/UPSCDashboardPage"));

// Admin UPSC Pages
const AdminUPSCQuizzes = lazy(() => import("@/pages/AdminUPSCQuizzes"));
const AdminUPSCFlashcards = lazy(() => import("@/pages/AdminUPSCFlashcards"));
const AdminUPSCNotes = lazy(() => import("@/pages/AdminUPSCNotes"));
const AdminUPSCPYQQuestions = lazy(() => import("@/pages/AdminUPSCPYQQuestions"));
const UPSCPYQPractice = lazy(() => import("@/pages/UPSCPYQPractice"));
const UPSCTopicMCQs = lazy(() => import("@/pages/UPSCTopicMCQs"));
const AdminImageMigration = lazy(() => import("@/pages/AdminImageMigration"));
const AdminChatbot = lazy(() => import("@/pages/AdminChatbot"));
const AdminKnowledgeReview = lazy(() => import("@/pages/AdminKnowledgeReview"));
const AdminKnowledgeGeneration = lazy(() => import("@/pages/AdminKnowledgeGeneration"));
const AdminTelegramInbox = lazy(() => import("@/pages/AdminTelegramInbox"));

const App = () => {
  return (
    <HelmetProvider>
      <ThemeProvider>
        <AuthProvider>
          <TranslationProvider>
            <TooltipProvider>
              <BrowserRouter>
                <ErrorBoundary>
                  <CSPHeaders />
                  <OptimizedCoreWebVitals />
                  <AdSenseSPAHandler />
                  <GARouteTracker />
                  <TranslationLoader />
                  <Toaster />
                  <Sonner />
                  <CookieConsent />
                  
                  <Suspense fallback={<LoadingScreen />}>
                  <Routes>
                    {/* Public Routes */}
                    <Route path="/" element={<NewsHomepage />} />
                    <Route path="/article/:slug" element={<ArticlePage />} />
                    <Route path="/category/:slug" element={<CategoryPage />} />
                    <Route path="/category/:slug/page/:pageNumber" element={<CategoryPage />} />
                    
            {/* Web3 for India Routes - Separate Layout */}
            <Route path="/web3forindia" element={<Web3Layout />}>
              <Route index element={<Web3ForIndia />} />
              <Route path="dashboard" element={<Web3Dashboard />} />
              <Route path="playground" element={<Web3CodePlayground />} />
              <Route path="snippet/:slug" element={<Web3SnippetPage />} />
              <Route path="learning-path/:slug" element={<Web3LearningPathDetail />} />
              <Route path="verify/:code" element={<Web3CertificateVerify />} />
              <Route path="sitemap.xml" element={<Web3SitemapXML />} />
              <Route path="about" element={<Web3AboutPage />} />
              {/* Support both URL patterns for backwards compatibility */}
              <Route path="article/:slug" element={<Web3ArticlePage />} />
              <Route path=":categorySlug/:articleSlug" element={<Web3ArticlePage />} />
              <Route path=":categorySlug" element={<Web3CategoryPage />} />
            </Route>

            {/* ExamBriefs Routes - Government Exam Preparation Section */}
            <Route path="/exambriefs" element={<ExamBriefsLayout />}>
              <Route index element={<ExamBriefsHome />} />
              <Route path="category/:slug" element={<ExamCategoryPage />} />
              <Route path=":examSlug" element={<ExamHubPage />} />
              <Route path=":examSlug/papers" element={<ExamPapersPage />} />
              <Route path=":examSlug/mock" element={<ExamMockPage />} />
              <Route path=":examSlug/papers/:paperId" element={<ExamPaperDetailPage />} />
              <Route path=":examSlug/practice/:attemptId" element={<ExamPracticePage />} />
              <Route path=":examSlug/result/:attemptId" element={<ExamResultPage />} />
              <Route path="dashboard" element={<ExamDashboardPage />} />

            </Route>

            {/* AI Exam Hub - JEE/NEET/CET AI Tutor, Notes & PYQs */}
            <Route path="/ai-exam-hub" element={<AIExamHubWorkspace />} />
            <Route path="/ai-exam-hub/:examSlug" element={<AIExamHubWorkspace />} />
            <Route path="/ai-exam-hub/:examSlug/:chapterSlug" element={<AIExamHubWorkspace />} />
            <Route path="/ai-exam-hub/:examSlug/:chapterSlug/pyq" element={<AIExamHubWorkspace />} />

            {/* UPSCBriefs Routes - UPSC Preparation Section */}
            <Route path="/upscbriefs" element={<UPSCLayout />}>
              <Route index element={<UPSCBriefs />} />
              <Route path="dashboard" element={<React.Suspense fallback={<div className="min-h-screen flex items-center justify-center">Loading...</div>}><UPSCDashboardPage /></React.Suspense>} />
              <Route path="about" element={<UPSCAboutPage />} />
              <Route path="prelims" element={<React.Suspense fallback={<div className="min-h-screen flex items-center justify-center">Loading...</div>}><UPSCPrelimsPage /></React.Suspense>} />
              <Route path="mains" element={<React.Suspense fallback={<div className="min-h-screen flex items-center justify-center">Loading...</div>}><UPSCMainsPage /></React.Suspense>} />
              <Route path="current-affairs" element={<React.Suspense fallback={<div className="min-h-screen flex items-center justify-center">Loading...</div>}><UPSCCurrentAffairsPage /></React.Suspense>} />
              <Route path="practice" element={<React.Suspense fallback={<div className="min-h-screen flex items-center justify-center">Loading...</div>}><UPSCPracticePage /></React.Suspense>} />
              <Route path="flashcards" element={<React.Suspense fallback={<div className="min-h-screen flex items-center justify-center">Loading...</div>}><UPSCFlashcardsPage /></React.Suspense>} />
              <Route path="quiz/:quizId" element={<React.Suspense fallback={<div className="min-h-screen flex items-center justify-center">Loading...</div>}><UPSCQuizPage /></React.Suspense>} />
              <Route path="resources" element={<React.Suspense fallback={<div className="min-h-screen flex items-center justify-center">Loading...</div>}><UPSCResourcesPage /></React.Suspense>} />
              <Route path="optional" element={<React.Suspense fallback={<div className="min-h-screen flex items-center justify-center">Loading...</div>}><UPSCOptionalPage /></React.Suspense>} />
              <Route path="contact" element={<React.Suspense fallback={<div className="min-h-screen flex items-center justify-center">Loading...</div>}><UPSCContactPage /></React.Suspense>} />
              <Route path="pyq-practice" element={<React.Suspense fallback={<div className="min-h-screen flex items-center justify-center">Loading...</div>}><UPSCPYQPractice /></React.Suspense>} />
              <Route path="topic-mcqs" element={<React.Suspense fallback={<div className="min-h-screen flex items-center justify-center">Loading...</div>}><UPSCTopicMCQs /></React.Suspense>} />
              <Route path="topic-mcqs/:subject" element={<React.Suspense fallback={<div className="min-h-screen flex items-center justify-center">Loading...</div>}><UPSCTopicMCQs /></React.Suspense>} />
              <Route path=":categorySlug/:articleSlug" element={<UPSCArticlePage />} />
              <Route path=":categorySlug" element={<UPSCCategoryPage />} />
            </Route>
                    
                    <Route path="/:parentSlug/:childSlug" element={<CategoryPage />} />
                    <Route path="/:parentSlug/:childSlug/page/:pageNumber" element={<CategoryPage />} />
                    <Route path="/rss" element={<RSSFeed />} />
                    <Route path="/sitemap.xml" element={<SitemapXML />} />
                    <Route path="/news-sitemap.xml" element={<NewsSitemapXML />} />
                    <Route path="/sitemap-tools.xml" element={<ToolsSitemapXML />} />
                    <Route path="/about" element={<AboutUs />} />
                    <Route path="/contact" element={<Contact />} />
                    <Route path="/author/:username" element={<AuthorPage />} />
                    <Route path="/subscription" element={<SubscriptionPage />} />
                    <Route path="/subscription-success" element={<SubscriptionSuccess />} />
                    <Route path="/subscription-canceled" element={<SubscriptionCanceled />} />
                    <Route path="/editorial-guidelines" element={<EditorialGuidelines />} />
                    <Route path="/newsletter-preferences" element={<NewsletterPreferencesPage />} />
                    <Route path="/privacy" element={<PrivacyPolicy />} />
                    <Route path="/terms" element={<TermsOfService />} />
                    <Route path="/cookies" element={<CookiePolicy />} />
                    <Route path="/disclaimer" element={<Disclaimer />} />
                    <Route path="/audit" element={<WebsiteAudit />} />
                    <Route path="/auth" element={<Auth />} />
          <Route path="/tools" element={<Tools />} />
          <Route path="/tools/pdf-tools" element={<PdfTools />} />
          <Route path="/tools/image-tools" element={<ImageTools />} />
          <Route path="/tools/jpg-to-pdf" element={<JpgToPdf />} />
          <Route path="/tools/merge-pdf" element={<MergePdf />} />
          <Route path="/tools/split-pdf" element={<SplitPdf />} />
          <Route path="/tools/compress-pdf" element={<CompressPdf />} />
          <Route path="/tools/pdf-to-word" element={<PdfToWord />} />
          <Route path="/tools/word-to-pdf" element={<WordToPdf />} />
          <Route path="/tools/excel-to-pdf" element={<ExcelToPdf />} />
          <Route path="/tools/jpg-to-png" element={<JpgToPng />} />
          <Route path="/tools/png-to-jpg" element={<PngToJpg />} />
          <Route path="/calculators" element={<CalculatorsHub />} />
          <Route path="/calculators/payroll" element={<PayrollCalculatorsHub />} />
          <Route path="/calculators/payroll/overtime-pay-calculator" element={<OvertimePayCalculator />} />
          <Route path="/calculators/payroll/hourly-paycheck-calculator" element={<HourlyPaycheckCalculator />} />
          <Route path="/calculators/payroll/salary-to-hourly-calculator" element={<SalaryToHourlyCalculator />} />
          <Route path="/calculators/payroll/freelance-rate-calculator" element={<FreelanceRateCalculator />} />
          <Route path="/calculators/exam-age-eligibility-calculator" element={<ExamAgeCalculator />} />
          <Route path="/calculators/student" element={<StudentCalculatorsHub />} />
          <Route path="/students" element={<StudentsHub />} />
          <Route path="/students/:classSlug" element={<StudentsClassPage />} />
          <Route path="/events" element={<EventsHub />} />
          <Route path="/events/topic/:topicSlug" element={<GlobalEventTopicPage />} />
          <Route path="/events/:countrySlug/:citySlug" element={<GlobalEventRoute />} />
          <Route path="/events/:slug" element={<GlobalEventRoute />} />
          <Route path="/hackathons" element={<HackathonsHub />} />
          <Route path="/hackathons/in/:citySlug" element={<HackathonLandingPage />} />
          <Route path="/hackathons/theme/:themeSlug" element={<HackathonLandingPage />} />
          <Route path="/hackathons/:slug" element={<HackathonDetailPage />} />
          <Route path="/calculators/student/gpa-calculator" element={<GpaCalculator />} />
          <Route path="/calculators/student/high-school-gpa-calculator" element={<HighSchoolGpaCalculator />} />
          <Route path="/calculators/student/final-grade-calculator" element={<FinalGradeCalculator />} />
          <Route path="/calculators/student/semester-grade-calculator" element={<SemesterGradeCalculator />} />
          <Route path="/calculators/student/weighted-grade-calculator" element={<WeightedGradeCalculator />} />
          <Route path="/tools/image-compressor" element={<ImageCompressor />} />
          <Route path="/tools/image-resizer" element={<ImageResizer />} />
          <Route path="/tools/image-cropper" element={<ImageCropper />} />
          <Route path="/tools/convert-to-webp" element={<ConvertToWebp />} />
          <Route path="/tools/pdf-to-excel" element={<PdfToExcel />} />
          <Route path="/tools/pdf-to-ppt" element={<PdfToPpt />} />
          <Route path="/tools/ppt-to-pdf" element={<PptToPdf />} />
          <Route path="/tools/pdf-to-jpg" element={<PdfToJpg />} />
          <Route path="/tools/pdf-watermark" element={<PdfWatermark />} />
          <Route path="/tools/ats-resume-checker" element={<AtsResumeChecker />} />
          <Route path="/tools-audit-report" element={<ToolsAuditReport />} />
          <Route path="/government-exams" element={<GovernmentExams />} />
          {/* Public knowledge base */}
          <Route path="/knowledge" element={<KnowledgeHome />} />
          <Route path="/knowledge/questions/:questionSlug" element={<KnowledgeQuestion />} />
          <Route path="/knowledge/:exam" element={<KnowledgeExam />} />
          <Route path="/knowledge/:exam/:chapter" element={<KnowledgeChapter />} />
          <Route path="/knowledge/:exam/:chapter/:concept" element={<KnowledgeConcept />} />
          <Route path="/government-exams/:slug" element={<GovernmentExamPapers />} />
          <Route path="/jobs/previous-year-papers" element={<PreviousYearPapers />} />
          <Route path="/jobs/previous-year-papers/:slug" element={<ExamPaperDetail />} />
          {/* Private Jobs */}
          <Route path="/private-jobs" element={<PrivateJobs />} />
          <Route path="/private-jobs/:slug" element={<JobDetailPage />} />
          <Route path="/admin/pyq" element={<AdminExamPapers />} />
          <Route path="/web-stories" element={<WebStoryIndex />} />
          <Route path="/amp-story/:category/:slug" element={<WebStoryPage />} />
          <Route path="/admin/web-stories/preview/:slug" element={<WebStoryPreview />} />
                    
                    {/* Admin Routes */}
                    <Route path="/admin/login" element={<AdminLogin />} />
                    <Route path="/admin" element={<AdminLayout />}>
                      <Route index element={<AdminDashboard />} />
                      <Route path="articles" element={<AdminArticles />} />
                      <Route path="articles/new" element={<AdminNewArticle />} />
                      <Route path="articles/:id/edit" element={<AdminEditArticle />} />
                      <Route path="engagement" element={<AdminEngagement />} />
                      <Route path="audit-report" element={<AuditReport />} />
                      <Route path="settings" element={<AdminSettings />} />
                      <Route path="exams" element={<AdminExams />} />
                      <Route path="exam-papers" element={<AdminExamPapers />} />
                      <Route path="exambriefs" element={<AdminExamBriefs />} />
                      <Route path="exambriefs/foundation" element={<AdminExamBriefsFoundation />} />
                      <Route path="school-resources" element={<AdminSchoolResources />} />
                      <Route path="affiliate-products" element={<AdminAffiliateProducts />} />
                      <Route path="corpus" element={<AdminCorpus />} />
                      <Route path="knowledge-review" element={<AdminKnowledgeReview />} />
                      <Route path="knowledge-generation" element={<AdminKnowledgeGeneration />} />
                      <Route path="telegram-inbox" element={<AdminTelegramInbox />} />


                      <Route path="upload-pyqs" element={<AdminExamPapers />} />
                      <Route path="admit-cards" element={<AdminAdmitCards />} />
                      <Route path="admit-cards/new" element={<AdminNewAdmitCard />} />
                      <Route path="cricket-matches" element={<AdminCricketMatches />} />
                      <Route path="videos" element={<AdminVideos />} />
                      <Route path="web-stories" element={<AdminWebStories />} />
                      <Route path="web-stories/new" element={<AdminNewWebStory />} />
                      <Route path="web-stories/:id/edit" element={<AdminEditWebStory />} />
                      <Route path="indexing" element={<AdminIndexingDashboard />} />
                      <Route path="seo-audit" element={<AdminSEOAudit />} />
                      <Route path="performance-insights" element={<AdminPerformanceInsights />} />
                      <Route path="jobs" element={<AdminJobs />} />
                      <Route path="jobs/new" element={<AdminJobForm />} />
                      <Route path="jobs/:id/edit" element={<AdminJobForm />} />
                      {/* UPSC Admin Routes */}
                      <Route path="upsc/quizzes" element={<AdminUPSCQuizzes />} />
                      <Route path="upsc/flashcards" element={<AdminUPSCFlashcards />} />
                      <Route path="upsc/notes" element={<AdminUPSCNotes />} />
                      <Route path="upsc/pyq-questions" element={<AdminUPSCPYQQuestions />} />
                      <Route path="image-migration" element={<AdminImageMigration />} />
                      <Route path="chatbot" element={<AdminChatbot />} />
                      <Route path="chatbot/:threadId" element={<AdminChatbot />} />
                    </Route>
                    
                    {/* Catch-all route */}
                    <Route path="*" element={<NotFound />} />
                  </Routes>
                </Suspense>
              </ErrorBoundary>
            </BrowserRouter>
          </TooltipProvider>
          </TranslationProvider>
        </AuthProvider>
      </ThemeProvider>
    </HelmetProvider>
  );
};

export default App;
