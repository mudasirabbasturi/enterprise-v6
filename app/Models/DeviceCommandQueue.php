<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class DeviceCommandQueue extends Model
{
    protected $table = 'device_command_queues';
    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'payload' => 'array',
            'delivered_at' => 'datetime',
        ];
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}
