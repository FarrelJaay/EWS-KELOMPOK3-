import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, tap } from 'rxjs';
import { LoginResponse, Pengguna, RegisterRequest, UserRole } from '../models/auth.model';

@Injectable({
  providedIn: 'root',
})
export class Auth {
  private readonly apiUrl = 'http://localhost:8080/api';
  private readonly tokenKey = 'lr_access_token';
  private readonly userKey = 'lr_pengguna';

  private platformId = inject(PLATFORM_ID);
  private http = inject(HttpClient);

  private currentUserSubject = new BehaviorSubject<Pengguna | null>(this.getStoredUser());
  currentUser$ = this.currentUserSubject.asObservable();

  private get isBrowser(): boolean {
    return isPlatformBrowser(this.platformId);
  }

  login(email: string, kataSandi: string): Observable<LoginResponse> {
    return this.http.post<LoginResponse>(`${this.apiUrl}/auth/login`, { email, kataSandi }).pipe(
      tap((res) => {
        const cleanUser: Pengguna = {
          ...res.pengguna,
          peran: String(res.pengguna.peran).trim() as UserRole,
        };
        if (this.isBrowser) {
          localStorage.setItem(this.tokenKey, res.accessToken);
          localStorage.setItem(this.userKey, JSON.stringify(cleanUser));
        }
        this.currentUserSubject.next(cleanUser);
      }),
    );
  }

  register(payload: RegisterRequest): Observable<LoginResponse | Pengguna | unknown> {
    return this.http.post(`${this.apiUrl}/auth/register`, payload).pipe(
      tap((res: any) => {
        if (res?.accessToken && res?.pengguna) {
          const cleanUser: Pengguna = {
            ...res.pengguna,
            peran: String(res.pengguna.peran).trim() as UserRole,
          };
          if (this.isBrowser) {
            localStorage.setItem(this.tokenKey, res.accessToken);
            localStorage.setItem(this.userKey, JSON.stringify(cleanUser));
          }
          this.currentUserSubject.next(cleanUser);
        }
      }),
    );
  }

  logout(): void {
    if (this.isBrowser) {
      localStorage.removeItem(this.tokenKey);
      localStorage.removeItem(this.userKey);
    }
    this.currentUserSubject.next(null);
  }

  getToken(): string | null {
    if (!this.isBrowser) {
      return null;
    }
    return localStorage.getItem(this.tokenKey);
  }

  getCurrentUser(): Pengguna | null {
    return this.currentUserSubject.value;
  }

  hasRole(...roles: UserRole[]): boolean {
    const peran = this.getCurrentUser()?.peran;
    return peran ? roles.includes(peran) : false;
  }

  private getStoredUser(): Pengguna | null {
    if (!this.isBrowser) {
      return null;
    }
    const raw = localStorage.getItem(this.userKey);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as Pengguna;
    } catch {
      return null;
    }
  }
}
