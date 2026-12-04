<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class LeaveBalance extends Model
{
    protected $fillable = [
        'user_id',
        'leave_type_id',
        'year',
        'allocated',
        'used',
        'pending',
        'remaining',
        'carry_forward',
        'working_months',
        'used_jan',
        'used_feb',
        'used_mar',
        'used_apr',
        'used_may',
        'used_jun',
        'used_jul',
        'used_aug',
        'used_sep',
        'used_oct',
        'used_nov',
        'used_dec',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function leaveType()
    {
        return $this->belongsTo(LeaveType::class);
    }

    /**
     * Recalculate and update the used, pending, and remaining balances for a user's leave type.
     */
    public static function updateBalances($userId, $leaveTypeId, $year)
    {
        $balance = self::firstOrCreate(
            ['user_id' => $userId, 'leave_type_id' => $leaveTypeId, 'year' => $year],
            ['allocated' => 0, 'used' => 0, 'pending' => 0, 'remaining' => 0, 'carry_forward' => 0, 'working_months' => 12]
        );

        $requests = LeaveRequest::where('user_id', $userId)
            ->where('leave_type_id', $leaveTypeId)
            ->where(function ($query) use ($year) {
                $query->whereYear('start_date', $year)
                    ->orWhereYear('end_date', $year);
            })
            ->get();

        $used = 0;
        $pending = 0;
        
        $monthlyUsed = [
            'used_jan' => 0, 'used_feb' => 0, 'used_mar' => 0, 'used_apr' => 0,
            'used_may' => 0, 'used_jun' => 0, 'used_jul' => 0, 'used_aug' => 0,
            'used_sep' => 0, 'used_oct' => 0, 'used_nov' => 0, 'used_dec' => 0,
        ];

        foreach ($requests as $request) {
            if ($request->start_date->year == $year) {
                if ($request->status === 'approved') {
                    $used += $request->total_days;
                    
                    // Simple assignment to start month
                    // In a production app, you might split the total_days across two months if it spans month boundaries
                    $monthMap = [
                        1 => 'used_jan', 2 => 'used_feb', 3 => 'used_mar', 4 => 'used_apr',
                        5 => 'used_may', 6 => 'used_jun', 7 => 'used_jul', 8 => 'used_aug',
                        9 => 'used_sep', 10 => 'used_oct', 11 => 'used_nov', 12 => 'used_dec'
                    ];
                    $monthKey = $monthMap[$request->start_date->month];
                    $monthlyUsed[$monthKey] += $request->total_days;
                    
                } elseif ($request->status === 'pending') {
                    $pending += $request->total_days;
                }
            }
        }

        $balance->update(array_merge([
            'used' => $used,
            'pending' => $pending,
            'remaining' => $balance->allocated + $balance->carry_forward - $used - $pending,
        ], $monthlyUsed));
    }
}
