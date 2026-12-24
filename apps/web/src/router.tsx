import { AI_MODES, type AiMode } from '@nc/shared'
import {
  Outlet,
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  redirect,
} from '@tanstack/react-router'
import { Layout } from './components/Layout'
import { ErrorScreen, NotFoundScreen } from './components/RouteStatus'
import type { AiSearch } from './routes/AiPortal'
import type { OverviewSearch } from './routes/CourseOverview'
import type { OrbitSearch } from './routes/OrbitViewer'
import type { PracticeSearch } from './routes/Practice'
import type { SetsSearch } from './routes/ProblemSets'
import type { TransferSearch } from './routes/TransferViewer'

const rootRoute = createRootRoute({ component: Outlet })

const Login = lazyRouteComponent(() => import('./routes/Login'), 'Login')
const Home = lazyRouteComponent(() => import('./routes/Home'), 'Home')
const DailyQuestions = lazyRouteComponent(() => import('./routes/DailyQuestions'), 'DailyQuestions')
const Study = lazyRouteComponent(() => import('./routes/Study'), 'Study')
const Lectures = lazyRouteComponent(() => import('./routes/Lectures'), 'Lectures')
const Links = lazyRouteComponent(() => import('./routes/Links'), 'Links')
const StudyPlan = lazyRouteComponent(() => import('./routes/StudyPlan'), 'StudyPlan')
const Practice = lazyRouteComponent(() => import('./routes/Practice'), 'Practice')
const MockExams = lazyRouteComponent(() => import('./routes/MockExams'), 'MockExams')
const MockExam = lazyRouteComponent(() => import('./routes/MockExam'), 'MockExam')
const PastExam = lazyRouteComponent(() => import('./routes/PastExam'), 'PastExam')
const Wiki = lazyRouteComponent(() => import('./routes/Wiki'), 'Wiki')
const CourseView = lazyRouteComponent(() => import('./routes/CourseView'), 'CourseView')
const PageEdit = lazyRouteComponent(() => import('./routes/PageEdit'), 'PageEdit')
const PageNew = lazyRouteComponent(() => import('./routes/PageEdit'), 'PageNew')
const PageView = lazyRouteComponent(() => import('./routes/PageView'), 'PageView')
const PageReview = lazyRouteComponent(() => import('./routes/PageReview'), 'PageReview')
const Formulas = lazyRouteComponent(() => import('./routes/Formulas'), 'Formulas')
const Calculators = lazyRouteComponent(() => import('./routes/Calculators'), 'Calculators')
const Constants = lazyRouteComponent(() => import('./routes/Constants'), 'Constants')
const ProblemSets = lazyRouteComponent(() => import('./routes/ProblemSets'), 'ProblemSets')
const CourseOverview = lazyRouteComponent(() => import('./routes/CourseOverview'), 'CourseOverview')
const AiPortal = lazyRouteComponent(() => import('./routes/AiPortal'), 'AiPortal')
const OrbitViewer = lazyRouteComponent(() => import('./routes/OrbitViewer'), 'OrbitViewer')
const TransferViewer = lazyRouteComponent(() => import('./routes/TransferViewer'), 'TransferViewer')
const Files = lazyRouteComponent(() => import('./routes/Files'), 'Files')
const Profile = lazyRouteComponent(() => import('./routes/Profile'), 'Profile')
const Backup = lazyRouteComponent(() => import('./routes/Backup'), 'Backup')
const AdminClaudeUsage = lazyRouteComponent(() => import('./routes/AdminClaudeUsage'), 'AdminClaudeUsage')

const loginRoute = createRoute({ getParentRoute: () => rootRoute, path: '/login', component: Login })

/** Everything behind sign-in, rendered inside the sidebar layout. */
const appRoute = createRoute({ getParentRoute: () => rootRoute, id: 'app', component: Layout })

const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined)

/** Practise's course and lecture, from the address. */
const practiceSearch = (s: Record<string, unknown>): PracticeSearch => {
  const lecture = Number(s.lecture)
  return {
    courseId: str(s.courseId),
    lecture: Number.isInteger(lecture) && lecture > 0 ? lecture : undefined,
  }
}

const routes = [
  createRoute({ getParentRoute: () => appRoute, path: '/', component: Home }),
  createRoute({ getParentRoute: () => appRoute, path: '/wiki', component: Wiki }),
  createRoute({ getParentRoute: () => appRoute, path: '/courses/$courseId', component: CourseView }),
  createRoute({
    getParentRoute: () => appRoute,
    path: '/courses/$courseId/overview',
    component: CourseOverview,
    validateSearch: (s: Record<string, unknown>): OverviewSearch => ({
      level: s.level === 'minute' || s.level === 'full' ? s.level : undefined,
    }),
  }),
  createRoute({
    getParentRoute: () => appRoute,
    path: '/pages/new',
    component: PageNew,
    validateSearch: (s: Record<string, unknown>): { courseId?: string } => ({ courseId: str(s.courseId) }),
  }),
  createRoute({ getParentRoute: () => appRoute, path: '/pages/$pageId', component: PageView }),
  createRoute({ getParentRoute: () => appRoute, path: '/pages/$pageId/review', component: PageReview }),
  createRoute({ getParentRoute: () => appRoute, path: '/pages/$pageId/edit', component: PageEdit }),
  createRoute({ getParentRoute: () => appRoute, path: '/formulas', component: Formulas }),
  createRoute({ getParentRoute: () => appRoute, path: '/daily', component: DailyQuestions }),
  createRoute({ getParentRoute: () => appRoute, path: '/study', component: Study }),
  createRoute({ getParentRoute: () => appRoute, path: '/lectures', component: Lectures }),
  createRoute({ getParentRoute: () => appRoute, path: '/links', component: Links }),
  createRoute({
    getParentRoute: () => appRoute,
    path: '/practise',
    component: Practice,
    validateSearch: practiceSearch,
  }),
  // Where Quiz practice was before Practise had its own place: old links still work.
  createRoute({
    getParentRoute: () => appRoute,
    path: '/study/practice',
    validateSearch: practiceSearch,
    beforeLoad: ({ search }) => {
      throw redirect({ to: '/practise', search, replace: true })
    },
  }),
  createRoute({
    getParentRoute: () => appRoute,
    path: '/study/mock',
    component: MockExams,
    validateSearch: (s: Record<string, unknown>): { courseId?: string } => ({ courseId: str(s.courseId) }),
  }),
  createRoute({ getParentRoute: () => appRoute, path: '/study/mock/$mockId', component: MockExam }),
  createRoute({ getParentRoute: () => appRoute, path: '/study/$planId', component: StudyPlan }),
  createRoute({
    getParentRoute: () => appRoute,
    path: '/study/exams/$examId',
    component: PastExam,
    validateSearch: (s: Record<string, unknown>): { courseId?: string } => ({ courseId: str(s.courseId) }),
  }),
  createRoute({
    getParentRoute: () => appRoute,
    path: '/calculators',
    component: Calculators,
    validateSearch: (s: Record<string, unknown>): { course?: string } => ({ course: str(s.course) }),
  }),
  createRoute({
    getParentRoute: () => appRoute,
    path: '/calculators/constants',
    component: Constants,
  }),
  createRoute({
    getParentRoute: () => appRoute,
    path: '/calculators/sets',
    component: ProblemSets,
    validateSearch: (s: Record<string, unknown>): SetsSearch => {
      const whole = (v: unknown) => {
        const n = typeof v === 'number' ? v : Number(v)
        return v === undefined || v === '' || !Number.isInteger(n) || n < 0 ? undefined : n
      }
      // A title or name of digits ("2024") comes back from the address as a number.
      const text = (v: unknown) => (typeof v === 'number' ? String(v) : str(v))
      return {
        c: str(s.c),
        n: whole(s.n),
        per: s.per === 'student' ? 'student' : undefined,
        names: text(s.names),
        code: whole(s.code),
        title: text(s.title),
        view: s.view === 'key' ? 'key' : undefined,
        steps: s.steps === false || s.steps === 'false' ? false : undefined,
      }
    },
  }),
  createRoute({ getParentRoute: () => appRoute, path: '/calculators/$calcId', component: Calculators }),
  createRoute({
    getParentRoute: () => appRoute,
    path: '/ai',
    component: AiPortal,
    validateSearch: (s: Record<string, unknown>): AiSearch => ({
      mode: AI_MODES.includes(s.mode as AiMode) ? (s.mode as AiMode) : undefined,
      q: str(s.q),
      pageId: str(s.pageId),
      thread: str(s.thread),
      prefill: str(s.prefill),
    }),
  }),
  createRoute({
    getParentRoute: () => appRoute,
    path: '/orbit',
    component: OrbitViewer,
    validateSearch: (s: Record<string, unknown>): OrbitSearch => {
      const num = (v: unknown) => (v === undefined || v === '' ? undefined : Number(v))
      return {
        body: str(s.body),
        name: str(s.name),
        epoch: str(s.epoch),
        a: num(s.a),
        e: num(s.e),
        i: num(s.i),
        raan: num(s.raan),
        argp: num(s.argp),
        nu: num(s.nu),
      }
    },
  }),
  createRoute({
    getParentRoute: () => appRoute,
    path: '/transfer',
    component: TransferViewer,
    validateSearch: (s: Record<string, unknown>): TransferSearch => {
      const num = (v: unknown) => (v === undefined || v === '' ? undefined : Number(v))
      return { body: str(s.body), r1: num(s.r1), r2: num(s.r2) }
    },
  }),
  createRoute({ getParentRoute: () => appRoute, path: '/files', component: Files }),
  createRoute({ getParentRoute: () => appRoute, path: '/profile', component: Profile }),
  createRoute({ getParentRoute: () => appRoute, path: '/backup', component: Backup }),
  createRoute({ getParentRoute: () => appRoute, path: '/admin/claude-usage', component: AdminClaudeUsage }),
] as const

const routeTree = rootRoute.addChildren([loginRoute, appRoute.addChildren([...routes])])

export const router = createRouter({
  routeTree,
  defaultPreload: 'intent',
  defaultErrorComponent: ErrorScreen,
  defaultNotFoundComponent: NotFoundScreen,
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
