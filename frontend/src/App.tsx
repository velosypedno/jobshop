import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AppLayout } from './components/layout/AppLayout'
import {
  HomePage,
  FactoryConfigListPage,
  FactoryConfigDetailPage,
  FactoryConfigCreatePage,
  ProblemListPage,
  ProblemDetailPage,
  ProblemCreatePage,
  SolverListPage,
  SolverDetailPage,
  SolverCreatePage,
  RunListPage,
  RunLaunchPage,
  RunSetDetailPage,
  RunDetailPage,
  BatchDetailPage,
  BatchProblemDetailPage,
} from './pages'

export default function App() {
  return (
    <BrowserRouter>
      <AppLayout>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/configs" element={<FactoryConfigListPage />} />
          <Route path="/configs/new" element={<FactoryConfigCreatePage />} />
          <Route path="/configs/:id" element={<FactoryConfigDetailPage />} />
          <Route path="/problems" element={<ProblemListPage />} />
          <Route path="/problems/new" element={<ProblemCreatePage />} />
          <Route path="/problems/:id" element={<ProblemDetailPage />} />
          <Route path="/solvers" element={<SolverListPage />} />
          <Route path="/solvers/new" element={<SolverCreatePage />} />
          <Route path="/solvers/:id" element={<SolverDetailPage />} />
          <Route path="/runs" element={<RunListPage />} />
          <Route path="/runs/new" element={<RunLaunchPage />} />
          <Route path="/runs/:id" element={<RunDetailPage />} />
          <Route path="/run-sets/:id" element={<RunSetDetailPage />} />
          <Route path="/batches/:id" element={<BatchDetailPage />} />
          <Route path="/batches/:id/problems/:problemId" element={<BatchProblemDetailPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppLayout>
    </BrowserRouter>
  )
}
