<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class EnterpriseConfig extends Model
{
    use HasFactory;

    protected $table = 'enterprise_configs';

    protected $fillable = ['key', 'value'];

    protected $casts = [
        'value' => 'json'
    ];

    /**
     * Helper to get a config value by key, with optional default.
     * Handles string, number, or JSON values safely.
     */
    public static function get(string $key, $default = null)
    {
        $record = static::where('key', $key)->first();
        if (!$record) {
            return $default;
        }

        return $record->value ?? $default;
    }

    /**
     * Helper to set or update a config value by key.
     */
    public static function set(string $key, $value): self
    {
        return static::updateOrCreate(
            ['key' => $key],
            ['value' => $value]
        );
    }

    /**
     * Get all configs as an associative key => value array.
     */
    public static function allKeyed(): array
    {
        return static::all()->pluck('value', 'key')->all();
    }
}
