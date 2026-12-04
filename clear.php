<?php
echo "<pre>";
echo shell_exec('php artisan optimize:clear');
echo "✅ Laravel cache cleared successfully!";
