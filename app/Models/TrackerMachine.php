<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class TrackerMachine extends Model
{
    protected $table = 'tracker_machines';
    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'pending_command' => 'array',
            'last_ping_at' => 'datetime',
        ];
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}
