import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';

import { Auth } from '../services/auth';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(Auth);
  const router = inject(Router);

  const token = authService.getToken();

  const isAuthEndpoint =
    req.url.includes('/api/auth/login') ||
    req.url.includes('/api/auth/register');

  // Endpoint publik tidak memerlukan JWT.
  const isPublicEndpoint =
    req.method === 'GET' &&
    (
      req.url.includes('/api/laporan/publik') ||
      req.url.includes('/api/jenis-bencana') ||
      req.url.includes('/api/peringatan')
    );

  const authReq =
    token && !isAuthEndpoint && !isPublicEndpoint
      ? req.clone({
          setHeaders: {
            Authorization: `Bearer ${token}`,
          },
        })
      : req;

  return next(authReq).pipe(
    catchError((err: HttpErrorResponse) => {
      if (
        err.status === 401 &&
        !isAuthEndpoint &&
        !isPublicEndpoint
      ) {
        authService.logout();
        router.navigate(['/login']);
      }

      return throwError(() => err);
    }),
  );
};
