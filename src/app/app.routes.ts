import { Routes } from '@angular/router';
import { DashboardPage } from './features/dashboard/dashboard-page/dashboard-page';
import { Login } from './features/auth/login/login';
import { Register } from './features/auth/register/register';
import { ReportCreatePage } from './features/reports/report-create-page/report-create-page';

export const routes: Routes = [
  { path: '', component: DashboardPage },
  { path: 'login', component: Login },
  { path: 'register', component: Register },
  { path: 'lapor', component: ReportCreatePage },
  { path: '**', redirectTo: '' },
];
