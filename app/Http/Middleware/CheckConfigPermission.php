<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

class CheckConfigPermission
{
    public function handle(Request $request, Closure $next)
    {
        $user = $request->user();
        if (!$user || !$user->role?->permissions->contains('name', 'V/U Config')) {
            abort(403, 'Unauthorized. You do not have the required V/U Config permission to access Settings.');
        }

        return $next($request);
    }
}
