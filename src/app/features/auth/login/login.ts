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
  private auth = inject(Auth);
  private router = inject(Router);

  email = '';
  kataSandi = '';
  isLoading = false;
  errorMessage = '';

  onSubmit(): void {
    if (!this.email.trim() || !this.kataSandi.trim()) {
      this.errorMessage = 'Email dan kata sandi wajib diisi.';
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';

    this.auth.login(this.email.trim(), this.kataSandi).subscribe({
      next: () => {
        this.isLoading = false;
        this.router.navigate(['/']);
      },
      error: (err) => {
        this.isLoading = false;
        this.errorMessage = err?.error?.message || 'Login gagal. Periksa email dan kata sandi.';
      },
    });
  }
}
