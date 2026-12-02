<?php

return [
    'messages' => [
        'max_length' => (int) env('CONNECT_MESSAGE_MAX_LENGTH', 5000),
        'per_page'   => (int) env('CONNECT_MESSAGES_PER_PAGE', 40),
    ],

    'attachments' => [
        'disk'               => 'private',
        'max_size_kb'        => (int) env('CONNECT_ATTACHMENT_MAX_KB', 10240), // 10 MB
        'max_files_per_msg'  => (int) env('CONNECT_ATTACHMENT_MAX_FILES', 5),
        'allowed_extensions' => [
            'jpg', 'jpeg', 'png', 'webp', 'gif',
            'pdf', 'doc', 'docx', 'xls', 'xlsx', 'txt', 'csv', 'zip',
        ],
        'allowed_mimes' => [
            'image/jpeg',
            'image/png',
            'image/webp',
            'image/gif',
            'application/pdf',
            'application/msword',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'application/vnd.ms-excel',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'text/plain',
            'text/csv',
            'application/zip',
            'application/x-zip-compressed',
        ],
        'blocked_extensions' => [
            'php', 'php3', 'php4', 'php5', 'phtml', 'phar',
            'exe', 'msi', 'bat', 'cmd', 'com', 'scr', 'vbs', 'ps1',
            'sh', 'bash', 'js', 'mjs', 'cjs', 'html', 'htm', 'svg', 'swf', 'dll',
        ],
    ],

    'presence' => [
        'online_threshold_seconds' => (int) env('CONNECT_ONLINE_THRESHOLD_SECONDS', 120),
    ],

    'rate_limits' => [
        'discover_per_minute' => 20,
        'send_per_minute'     => 60,
        'typing_per_minute'   => 90,
    ],
];
