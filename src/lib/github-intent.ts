type RecentMessage = { role?: string; content?: string };

const GITHUB_CONTEXT = /github|gihub|gihuft|git hub|مستودع|مستودعي|المستودع|repository|repo|pull request|branch|فرع|حساب github|ربط github|تفويض github/i;
const ACTION = /\b(inspect|review|audit|scan|publish|push|commit|deploy|fix|modify|update|edit|implement|create|build|debug|add|remove|refactor|repair|write|generate|test|run|open|view|browse|status|list|show|check|authorize|authorization|connect|link)\b|انشر|النشر|نشر|ارفع|رفع|افحص|فحص|راجع|مراجعة|تدقيق|تحقق|اعرض|أظهر|اظهر|استعرض|افتح|حالة|اصلح|أصلح|تصحيح|صحح|عدل|عدّل|تعديل|تعديلات|احذف|نفذ|نفّذ|احفظ|حفظ|بناء|ابن|برمج|اكتب|اختبر|شغل|شغّل|تفويض|فوّض|فوض|اربط|ربط/i;
const CODE_SIGNAL = /code|source|file|files|software|application|app|bug|error|program|documentation|readme|tests?|specs?|تعديلات|الكود|كود|ملف|ملفات|برمجة|تطبيق|برنامج|خطأ|أخطاء|مشكلة|توثيق|اختبارات/i;
const NON_GITHUB_TASK = /\b(email|letter|recipe|story|poem|translate|translation|summari[sz]e|summary|social post|marketing copy)\b|بريد|رسالة|وصفة|قصة|قصيدة|ترجم|ترجمة|لخص|تلخيص|ملخص/i;
const PROJECT_BUILD = /project|website|موقع|مشروع/i;
const BUILD_ACTION = /\b(build|create|implement|deploy|fix|modify|update|debug)\b|برمج|بناء|انشئ|أنشئ|نفذ|نفّذ|اصلح|أصلح/i;
const CREATIVE_ONLY = /logo|image|poster|thumbnail|video|design|شعار|صورة|ملصق|فيديو|تصميم/i;

export function shouldRouteToGitHubIntent(value: string, recentMessages: RecentMessage[] = []) {
  const request = value.trim();
  if (!request) return false;
  const awaitingRepository = recentMessages.slice(-3).some(message => typeof message.content === "string" && /اكتب اسم المستودع|type the repository name/i.test(message.content));
  if (awaitingRepository && /^[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)?$/.test(request)) return true;
  if (!ACTION.test(request)) return false;
  if (NON_GITHUB_TASK.test(request) && !CODE_SIGNAL.test(request) && !GITHUB_CONTEXT.test(request)) return false;
  const recentContext = recentMessages.slice(-6).some(message => typeof message.content === "string" && GITHUB_CONTEXT.test(message.content));
  const githubContext = GITHUB_CONTEXT.test(request) || recentContext;
  const hasCodeSignal = CODE_SIGNAL.test(request);
  const projectBuildSignal = PROJECT_BUILD.test(request) && BUILD_ACTION.test(request);
  const creativeOnly = CREATIVE_ONLY.test(request) && !hasCodeSignal && !githubContext;
  const githubArtifact = hasCodeSignal || (projectBuildSignal && !creativeOnly);
  return githubContext || githubArtifact;
}
