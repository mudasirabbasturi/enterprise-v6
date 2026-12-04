<?php

namespace App\Models;

/**
 * Backward compatibility alias for EnterpriseConfig.
 * Points to `enterprise_configs` table so existing legacy references work without breaking.
 */
class PayrollConfig extends EnterpriseConfig
{
    protected $table = 'enterprise_configs';
}
