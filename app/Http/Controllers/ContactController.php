<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Inertia\Inertia;

class ContactController extends Controller
{
    public function Index(Request $request)
    {
        $contactEmail = DB::table('contact_submissions')
            ->orderBy('created_at', 'desc')
            ->get();
            
        return Inertia('Pages/Contact/Index', [
            'contactEmail' => $contactEmail,
        ]);
    }

    public function MarkAsRead(Request $request, $id)
    {
        // Check if record exists
        $contactEmail = DB::table('contact_submissions')->find($id);
        
        if (!$contactEmail) {
            return response()->json([
                'success' => false,
                'message' => 'Contact submission not found',
            ], 404);
        }

        // Update using Query Builder
        DB::table('contact_submissions')
            ->where('id', $id)
            ->update([
                'is_read' => 1,
                'updated_at' => now(),
            ]);
        // return redirect()->back()->with('message', 'Contact marked as read successfully.');
        return response()->json([
            'success' => true,
            'message' => 'Contact marked as read',
            'data' => [
                'id' => $id,
                'is_read' => 1,
            ],
        ]);
    }

    public function Destroy(Request $request, $id)
    {
        // Check if record exists
        $contactEmail = DB::table('contact_submissions')->find($id);
        
        if (!$contactEmail) {
            return response()->json([
                'success' => false,
                'message' => 'Contact submission not found',
            ], 404);
        }

        // Delete using Query Builder
        DB::table('contact_submissions')
            ->where('id', $id)
            ->delete();

        return response()->json([
            'success' => true,
            'message' => 'Contact submission deleted successfully',
            'data' => [
                'id' => $id,
            ],
        ]);
    }
}