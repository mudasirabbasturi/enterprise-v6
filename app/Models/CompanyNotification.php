<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class CompanyNotification extends Model
{
    protected $table = 'company_notifications';
    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'target_user_ids' => 'array',
            'expires_at' => 'datetime',
            'show_on_top' => 'boolean',
        ];
    }
}
