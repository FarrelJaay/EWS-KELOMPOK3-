import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Auth } from '../services/auth';
import { UserRole } from '../models/auth.model';

export const roleGuard: CanActivateFn = (route) => {
  const auth = inject(Auth);
  const router = inject(Router);

  if (!auth.getToken() || !auth.getCurrentUser()) {
    return router.createUrlTree(['/login']);
  }

  const roles = route.data['roles'] as UserRole[] | undefined;
  if (roles?.some((role) => auth.hasRole(role))) return true;

  if (auth.hasRole('ADMIN')) return router.createUrlTree(['/admin']);
  if (auth.hasRole('WARGA')) return router.createUrlTree(['/user']);
  return router.createUrlTree(['/login']);
};
