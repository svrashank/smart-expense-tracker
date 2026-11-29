import { lazy, useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import './App.css'
import DashboardLayout from './components/DashboardLayout'
// Standalone pages stay in the main bundle: they're small, and they're the first
// thing a signed-out visitor sees, so they paint without a second request.
import Login from './pages/Login'
import SignUp from './pages/SignUp'
import NotFound from './pages/NotFound'

// Signed-in pages load on demand, each in its own chunk (charts only ship with
// the pages that draw them). DashboardLayout's Suspense shows a page skeleton
// while a chunk arrives.
const pages = {
  Home: () => import('./pages/Home'),
  Transactions: () => import('./pages/Transactions'),
  Budgets: () => import('./pages/Budgets'),
  Goals: () => import('./pages/Goals'),
  Investments: () => import('./pages/Investments'),
  Accounts: () => import('./pages/Accounts'),
  Insights: () => import('./pages/Insights'),
  Import: () => import('./pages/Import'),
  ImportReview: () => import('./pages/ImportReview'),
  HoldingsImportReview: () => import('./pages/HoldingsImportReview'),
  Settings: () => import('./pages/Settings'),
}
const Home = lazy(pages.Home)
const Transactions = lazy(pages.Transactions)
const Budgets = lazy(pages.Budgets)
const Goals = lazy(pages.Goals)
const Investments = lazy(pages.Investments)
const Accounts = lazy(pages.Accounts)
const Insights = lazy(pages.Insights)
const Import = lazy(pages.Import)
const ImportReview = lazy(pages.ImportReview)
const HoldingsImportReview = lazy(pages.HoldingsImportReview)
const Settings = lazy(pages.Settings)

// Once the first page is up and the browser is idle, fetch the other pages' code
// in the background, so moving around later never waits on the network.
function usePrefetchPages() {
  useEffect(() => {
    const prefetch = () => Object.values(pages).forEach((load) => load().catch(() => {}))
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(prefetch, { timeout: 4000 })
      return () => window.cancelIdleCallback(id)
    }
    const id = setTimeout(prefetch, 2000)
    return () => clearTimeout(id)
  }, [])
}

function App() {
  usePrefetchPages()

  return (
    <BrowserRouter>
      <Routes>
        <Route path='/' element={<Navigate to='/home' replace />} />
        <Route path='/login' element={<Login />} />
        <Route path='/signup' element={<SignUp />} />
        <Route element={<DashboardLayout />}>
          <Route path='/home' element={<Home />} />
          <Route path='/transactions' element={<Transactions />} />
          <Route path='/budgets' element={<Budgets />} />
          <Route path='/goals' element={<Goals />} />
          <Route path='/investments' element={<Investments />} />
          <Route path='/accounts' element={<Accounts />} />
          <Route path='/insights' element={<Insights />} />
          <Route path='/import' element={<Import />} />
          <Route path='/import/holdings/:id' element={<HoldingsImportReview />} />
          <Route path='/import/:id' element={<ImportReview />} />
          <Route path='/settings' element={<Settings />} />
          <Route path='/profile' element={<Navigate to='/settings' replace />} />
        </Route>
        <Route path='*' element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
