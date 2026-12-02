import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, tap } from 'rxjs';
import { LoginResponse, Pengguna, UserRole } from '../models/auth.model';

@Injectable({
  providedIn: 'root',
})
export class Auth {
  private readonly apiUrl = 'http://localhost:8080/api';
  private readonly tokenKey = 'lr_access_token';
  private readonly userKey = 'lr_pengguna';

  private currentUserSubject = new BehaviorSubject<Pengguna | null>(this.getStoredUser());
  currentUser$ = this.currentUserSubject.asObservable();

  constructor(private http: HttpClient) {}

  login(email: string, kataSandi: string): Observable<LoginResponse> {
    return this.http.post<LoginResponse>(`${this.apiUrl}/auth/login`, { email, kataSandi }).pipe(
      tap((res) => {
        const cleanUser: Pengguna = {
          ...res.pengguna,
          peran: String(res.pengguna.peran).trim() as UserRole,
        };
        localStorage.setItem(this.tokenKey, res.accessToken);
        localStorage.setItem(this.userKey, JSON.stringify(cleanUser));
        this.currentUserSubject.next(cleanUser);
      }),
    );
  }

  logout(): void {
    localStorage.removeItem(this.tokenKey);
    localStorage.removeItem(this.userKey);
    this.currentUserSubject.next(null);
  }

  getToken(): string | null {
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
    const raw = localStorage.getItem(this.userKey);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as Pengguna;
    } catch {
      return null;
    }
  }
}
