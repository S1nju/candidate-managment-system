<?php

namespace App\Modules\Catalog\Services;

use App\Modules\Catalog\Models\Agency;
use TCPDF;

/**
 * Printable A4 recruiting poster for an agency, built on the fly so every
 * agency (including new ones) always has an up-to-date poster. The QR code
 * is drawn as vectors, so it stays sharp at any print size.
 */
class AgencyPosterService
{
    private const PAGE_W = 210;

    private const DARK = [20, 20, 20];

    private const AMBER = [236, 180, 40];

    private const GREY = [110, 110, 110];

    public function publicLink(Agency $agency): string
    {
        return rtrim((string) config('app.frontend_url', config('app.url')), '/').'/apply/'.$agency->uuid;
    }

    /**
     * Agencies are named "Ville - Prénom(s)": the poster only shows the city,
     * i.e. everything before the first " - " (so "Clermont-Ferrand" stays whole).
     */
    public function cityName(string $agencyName): string
    {
        $city = trim(explode(' - ', $agencyName, 2)[0]);

        return $city !== '' ? $city : trim($agencyName);
    }

    public function render(Agency $agency): string
    {
        $link = $this->publicLink($agency);

        $pdf = new TCPDF('P', 'mm', 'A4', true, 'UTF-8', false);
        $pdf->SetCreator('SignMe');
        $pdf->SetTitle('Affiche '.$agency->name);
        $pdf->setPrintHeader(false);
        $pdf->setPrintFooter(false);
        $pdf->SetMargins(0, 0, 0);
        $pdf->SetAutoPageBreak(false, 0);
        $pdf->AddPage();

        $this->header($pdf, $this->cityName($agency->name));
        $this->qrCard($pdf, $link);
        $this->callToAction($pdf);
        $this->footer($pdf, $link);

        return $pdf->Output('', 'S');
    }

    private function header(TCPDF $pdf, string $city): void
    {
        $pdf->SetFillColor(...self::DARK);
        $pdf->Rect(0, 0, self::PAGE_W, 156, 'F');

        // Small amber label above the title
        $pdf->SetFillColor(...self::AMBER);
        $pdf->Rect(self::PAGE_W / 2 - 9, 22, 18, 1.4, 'F');
        $pdf->SetTextColor(...self::AMBER);
        $pdf->SetFont('helvetica', 'B', 10);
        $pdf->setFontSpacing(0.9);
        $pdf->SetXY(0, 27);
        $pdf->Cell(self::PAGE_W, 6, 'RECRUTEMENT', 0, 1, 'C');
        $pdf->setFontSpacing(0);

        $pdf->SetTextColor(255, 255, 255);
        $pdf->SetFont('helvetica', 'B', 40);
        $pdf->SetXY(0, 36);
        $pdf->Cell(self::PAGE_W, 16, 'On recrute', 0, 1, 'C');

        // City: shrink long names so they stay on one line
        $name = 'à '.$city;
        $size = 40;
        $pdf->SetFont('helvetica', 'B', $size);
        while ($size > 20 && $pdf->GetStringWidth($name) > 170) {
            $size--;
            $pdf->SetFont('helvetica', 'B', $size);
        }
        $pdf->SetTextColor(...self::AMBER);
        $pdf->SetXY(17, 54);
        // Very long names are squeezed horizontally rather than wrapped
        $pdf->Cell(176, 16, $name, 0, 1, 'C', false, '', 1);
    }

    private function qrCard(TCPDF $pdf, string $link): void
    {
        $x = 35;
        $y = 88;
        $size = 140;

        // Soft shadow, then the white card
        $pdf->SetFillColor(0, 0, 0);
        $pdf->SetAlpha(0.18);
        $pdf->RoundedRect($x + 1.2, $y + 2.2, $size, $size, 7, '1111', 'F');
        $pdf->SetAlpha(1);
        $pdf->SetFillColor(255, 255, 255);
        $pdf->SetDrawColor(229, 229, 229);
        $pdf->SetLineWidth(0.3);
        $pdf->RoundedRect($x, $y, $size, $size, 7, '1111', 'DF');

        $padding = 11;
        $pdf->write2DBarcode($link, 'QRCODE,M', $x + $padding, $y + $padding, $size - 2 * $padding, $size - 2 * $padding, [
            'border' => false,
            'padding' => 0,
            'fgcolor' => self::DARK,
            'bgcolor' => false,
        ], 'N');
    }

    private function callToAction(TCPDF $pdf): void
    {
        $pdf->SetTextColor(...self::DARK);
        $pdf->SetFont('helvetica', 'B', 28);
        $pdf->SetXY(0, 236);
        $pdf->Cell(self::PAGE_W, 12, 'Scannez pour postuler', 0, 1, 'C');

        $pdf->SetTextColor(...self::GREY);
        $pdf->SetFont('helvetica', '', 12);
        $pdf->SetXY(0, 249);
        $pdf->Cell(self::PAGE_W, 6, 'Visez le QR code avec l\'appareil photo de votre téléphone.', 0, 1, 'C');

        $steps = ['Scannez le QR code', 'Remplissez votre candidature', 'Signez votre contrat en ligne'];
        $colW = 170 / count($steps);
        foreach ($steps as $i => $label) {
            $cx = 20 + $colW * $i + $colW / 2;
            $pdf->SetFillColor(...self::AMBER);
            $pdf->Circle($cx, 265, 4, 0, 360, 'F');
            $pdf->SetTextColor(...self::DARK);
            $pdf->SetFont('helvetica', 'B', 11);
            $pdf->SetXY($cx - 4, 262);
            $pdf->Cell(8, 6, (string) ($i + 1), 0, 0, 'C');
            $pdf->SetFont('helvetica', '', 10);
            $pdf->SetXY($cx - $colW / 2, 270.5);
            $pdf->Cell($colW, 5, $label, 0, 0, 'C');
        }
    }

    private function footer(TCPDF $pdf, string $link): void
    {
        $pdf->SetFillColor(...self::AMBER);
        $pdf->Rect(0, 284, self::PAGE_W, 13, 'F');
        $pdf->SetTextColor(...self::DARK);
        $pdf->SetFont('helvetica', '', 8);
        $pdf->SetXY(0, 287.5);
        $pdf->Cell(self::PAGE_W, 6, $link, 0, 0, 'C');
    }
}
