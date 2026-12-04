<?php

namespace App\Http\Controllers;

use App\Models\EnterpriseConfig;
use Illuminate\Http\Request;

class PayrollConfigController extends Controller
{
    public function update(Request $request)
    {
        $validated = $request->validate([
            'settings' => 'required|array',
            'settings.*' => 'nullable'
        ]);

        foreach ($validated['settings'] as $key => $value) {
            EnterpriseConfig::set($key, $value ?? '');
        }

        return redirect()->back()->with('message', 'Payroll settings updated successfully.');
    }
}
