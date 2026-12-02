import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Auth } from '../../../core/services/auth';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './register.html',
  styleUrl: './register.css',
})
export class Register {
  private auth = inject(Auth);
  private router = inject(Router);

  nama = '';
  email = '';
  nomorTelepon = '';
  kataSandi = '';
  konfirmasiSandi = '';
  showPassword = false;
  showConfirmPassword = false;
  isLoading = false;
  errorMessage = '';
  successMessage = '';

  togglePasswordVisibility(): void {
    this.showPassword = !this.showPassword;
  }

  toggleConfirmPasswordVisibility(): void {
    this.showConfirmPassword = !this.showConfirmPassword;
  }

  onSubmit(): void {
    this.errorMessage = '';
    this.successMessage = '';

    if (!this.nama.trim() || !this.email.trim() || !this.kataSandi.trim()) {
      this.errorMessage = 'Nama lengkap, email, dan kata sandi wajib diisi.';
      return;
    }

    if (this.kataSandi !== this.konfirmasiSandi) {
      this.errorMessage = 'Konfirmasi kata sandi tidak cocok.';
      return;
    }

    this.isLoading = true;

    const cleanPhone = this.nomorTelepon.trim();

    this.auth
      .register({
        nama: this.nama.trim(),
        email: this.email.trim(),
        kataSandi: this.kataSandi,
        ...(cleanPhone ? { nomorTelepon: cleanPhone } : {}),
      })
      .subscribe({
        next: (res: any) => {
          this.isLoading = false;
          if (res?.accessToken) {
            this.router.navigate(['/']);
          } else {
            this.successMessage = 'Registrasi berhasil! Mengarahkan ke halaman masuk...';
            setTimeout(() => {
              this.router.navigate(['/login']);
            }, 1000);
          }
        },
        error: (err) => {
          this.isLoading = false;
          this.errorMessage =
            err?.error?.message || 'Registrasi gagal. Cek kembali data atau koneksi backend.';
        },
      });
  }
}
