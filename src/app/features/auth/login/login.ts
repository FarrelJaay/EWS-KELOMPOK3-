import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Auth } from '../../../core/services/auth';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);

  email = '';
  kataSandi = '';
  isLoading = false;
  errorMessage = '';

  onSubmit(): void {
    if (!this.email.trim() || !this.kataSandi) {
      this.errorMessage = 'Email dan kata sandi wajib diisi.';
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';

    this.auth.login(this.email.trim(), this.kataSandi).subscribe({
      next: (response) => {
        this.isLoading = false;
        if (response.pengguna.peran === 'ADMIN') {
          void this.router.navigateByUrl('/admin');
        } else if (response.pengguna.peran === 'WARGA') {
          void this.router.navigateByUrl('/user');
        } else {
          this.auth.logout();
          this.errorMessage = 'Role akun tidak dikenal. Hubungi administrator.';
        }
      },
      error: (error) => {
        this.isLoading = false;
        if (error?.status === 401) {
          this.errorMessage = 'Email atau kata sandi salah.';
        } else if (error?.status === 0) {
          this.errorMessage = 'Backend tidak dapat dihubungi. Pastikan server aktif.';
        } else {
          this.errorMessage =
            error?.error?.detail ||
            error?.error?.message ||
            `Login gagal (HTTP ${error?.status ?? 'tidak diketahui'}).`;
        }
      },
    });
  }
}
