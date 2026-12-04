<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class TrackerRelease extends Model
{
    protected $table = 'tracker_releases';
    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'is_mandatory' => 'boolean',
            'is_active' => 'boolean',
        ];
    }
}
