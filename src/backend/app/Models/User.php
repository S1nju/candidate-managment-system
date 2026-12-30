<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;
use Spatie\Permission\Traits\HasRoles;

class User extends Authenticatable
{
    /** @use HasFactory<\Database\Factories\UserFactory> */
    use HasApiTokens, HasFactory, HasRoles, Notifiable, SoftDeletes;

    /**
     * The attributes that are mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'name',
        'email',
        'password',
        'force_password_reset',
    ];

    /**
     * The attributes that should be hidden for serialization.
     *
     * @var list<string>
     */
    protected $hidden = [
        'password',
        'remember_token',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'force_password_reset' => 'boolean',
        ];
    }

    /**
     * Get the audit logs for the user.
     */
    public function auditLogs(): \Illuminate\Database\Eloquent\Relations\HasMany
    {
        return $this->hasMany(\App\Modules\Audit\Models\AuditLog::class);
    }

    /**
     * Permission names the frontend uses to show or hide actions.
     * Admin implicitly holds every permission (see Gate::before).
     *
     * @return list<string>
     */
    public function abilityNames(): array
    {
        if ($this->hasRole('admin')) {
            return \App\Modules\Users\Support\Permissions::all();
        }

        return $this->getAllPermissions()->pluck('name')->values()->all();
    }

    /**
     * User payload returned to the SPA: roles plus resolved abilities.
     */
    public function toAuthPayload(): static
    {
        $this->load('roles');
        $this->setAttribute('abilities', $this->abilityNames());

        return $this;
    }
}
