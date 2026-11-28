<?php
ini_set('session.use_strict_mode', '1');
session_set_cookie_params(['httponly' => true, 'secure' => (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off'), 'samesite' => 'Lax']);
session_start();
require __DIR__ . '/config.php';
function redirect_status(string $status): never { header('Location: contact.php?status=' . rawurlencode($status), true, 303); exit; }
if ($_SERVER['REQUEST_METHOD'] !== 'POST') { header('Allow: POST'); http_response_code(405); exit('Method not allowed'); }
$submittedToken = (string)($_POST['csrf_token'] ?? '');
$sessionToken = (string)($_SESSION['velostrix_csrf'] ?? '');
if ($submittedToken === '' || $sessionToken === '' || !hash_equals($sessionToken, $submittedToken)) { redirect_status('csrf'); }
if (!empty($_POST['website'])) { redirect_status('success'); }
$now = time();
$last = (int)($_SESSION['velostrix_last_submit'] ?? 0);
if ($last && ($now - $last) < 45) { redirect_status('rate'); }
$name = preg_replace('/[\r\n]+/', ' ', trim(strip_tags((string)($_POST['name'] ?? ''))));
$email = trim((string)($_POST['email'] ?? ''));
$phone = preg_replace('/[\r\n]+/', ' ', trim(strip_tags((string)($_POST['phone'] ?? ''))));
$interest = trim(strip_tags((string)($_POST['interest'] ?? '')));
$message = trim(strip_tags((string)($_POST['message'] ?? '')));
$consent = (string)($_POST['consent'] ?? '');
$allowed = ['General enquiry','ROZEL AI','Orbellium','Velostrix Education','Velostrix Business','Partnership / Collaboration','Careers'];
if ($name === '' || mb_strlen($name) > 100 || !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 190 || strlen($phone) > 30 || !in_array($interest, $allowed, true) || $message === '' || mb_strlen($message) > 4000 || $consent !== 'yes') { redirect_status('invalid'); }
$subject = 'Velostrix website enquiry — ' . $interest;
$body = "A new enquiry was submitted through velostrix.com\n\n" .
        "Name: {$name}\nEmail: {$email}\nPhone: " . ($phone !== '' ? $phone : 'Not provided') . "\nArea: {$interest}\n\nMessage:\n{$message}\n\nConsent: Yes\nReceived: " . date(DATE_ATOM);
$headers = [
  'From: ' . MAIL_FROM_NAME . ' <' . MAIL_FROM . '>',
  'Reply-To: ' . $email,
  'MIME-Version: 1.0',
  'Content-Type: text/plain; charset=UTF-8',
  'X-Mailer: PHP/' . phpversion()
];
$sent = @mail(CONTACT_RECIPIENT, '=?UTF-8?B?' . base64_encode($subject) . '?=', $body, implode("\r\n", $headers), '-f' . MAIL_FROM);
if (!$sent) { redirect_status('failed'); }
$_SESSION['velostrix_last_submit'] = $now;
$_SESSION['velostrix_csrf'] = bin2hex(random_bytes(32));
redirect_status('success');
