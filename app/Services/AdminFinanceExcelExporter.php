<?php

namespace App\Services;

use ZipArchive;

class AdminFinanceExcelExporter
{
    /**
     * Build a genuine 10-worksheet OOXML (.xlsx) workbook using PHP ZipArchive.
     *
     * @param  array<string, array<int, array<int, string|int|float|null>>>  $sheets
     */
    public function buildXlsxBinary(array $sheets): string
    {
        $tmpPath = tempnam(sys_get_temp_dir(), 'mp_xlsx_');
        $zip = new ZipArchive();
        if ($zip->open($tmpPath, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
            throw new \RuntimeException('Unable to create Excel (.xlsx) archive.');
        }

        $sheetNames = array_keys($sheets);

        // 1. [Content_Types].xml
        $overrides = '';
        foreach ($sheetNames as $idx => $name) {
            $n = $idx + 1;
            $overrides .= '<Override PartName="/xl/worksheets/sheet' . $n . '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
        }
        $contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            . '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            . '<Default Extension="xml" ContentType="application/xml"/>'
            . '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
            . '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
            . $overrides
            . '</Types>';
        $zip->addFromString('[Content_Types].xml', $contentTypes);

        // 2. _rels/.rels
        $zip->addFromString('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            . '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
            . '</Relationships>');

        // 3. xl/styles.xml (header bold navy fill + clean border + numeric 2-decimal format)
        $stylesXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            . '<fonts count="3">'
            . '<font><sz val="10"/><name val="Calibri"/><color rgb="FF0F172A"/></font>'
            . '<font><b/><sz val="10"/><name val="Calibri"/><color rgb="FFFFFFFF"/></font>'
            . '<font><b/><sz val="11"/><name val="Calibri"/><color rgb="FF1E3A8A"/></font>'
            . '</fonts>'
            . '<fills count="3">'
            . '<fill><patternFill patternType="none"/></fill>'
            . '<fill><patternFill patternType="gray125"/></fill>'
            . '<fill><patternFill patternType="solid"><fgColor rgb="FF1E3A8A"/></patternFill></fill>'
            . '</fills>'
            . '<borders count="2">'
            . '<border/>'
            . '<border><left style="thin"><color rgb="FFE2E8F0"/></left><right style="thin"><color rgb="FFE2E8F0"/></right><top style="thin"><color rgb="FFE2E8F0"/></top><bottom style="thin"><color rgb="FFE2E8F0"/></bottom></border>'
            . '</borders>'
            . '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
            . '<cellXfs count="4">'
            . '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0"/>'
            . '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1"/>'
            . '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
            . '<xf numFmtId="4" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1"/>'
            . '</cellXfs>'
            . '</styleSheet>';
        $zip->addFromString('xl/styles.xml', $stylesXml);

        // 4. xl/workbook.xml + xl/_rels/workbook.xml.rels
        $wbSheets = '';
        $wbRels = '';
        foreach ($sheetNames as $idx => $name) {
            $n = $idx + 1;
            $safeName = htmlspecialchars(mb_substr(preg_replace('/[:\\\\\/?*\[\]]/', ' ', $name), 0, 31), ENT_XML1);
            $wbSheets .= '<sheet name="' . $safeName . '" sheetId="' . $n . '" r:id="rId' . $n . '"/>';
            $wbRels .= '<Relationship Id="rId' . $n . '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' . $n . '.xml"/>';
        }
        $wbRels .= '<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>';

        $zip->addFromString('xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
            . '<sheets>' . $wbSheets . '</sheets>'
            . '</workbook>');

        $zip->addFromString('xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            . '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' . $wbRels . '</Relationships>');

        // 5. Individual Worksheet XML files
        $idx = 1;
        foreach ($sheets as $rows) {
            $xmlRows = '';
            foreach (array_values($rows) as $rIdx => $row) {
                $rNum = $rIdx + 1;
                $xmlRows .= '<row r="' . $rNum . '">';
                foreach (array_values($row) as $cIdx => $val) {
                    $colRef = $this->colLetter($cIdx) . $rNum;
                    $isHeaderRow = $rIdx === 0 || ($rIdx === 2 && count($row) > 2);
                    $style = $rIdx === 0 ? '2' : ($rIdx === 2 && count($row) > 1 ? '1' : '0');

                    if (is_int($val) || is_float($val)) {
                        $numStyle = ($rIdx > 2 && is_float($val)) ? '3' : $style;
                        $xmlRows .= '<c r="' . $colRef . '" s="' . $numStyle . '"><v>' . $val . '</v></c>';
                    } else {
                        $str = htmlspecialchars((string) ($val ?? ''), ENT_XML1);
                        $xmlRows .= '<c r="' . $colRef . '" t="inlineStr" s="' . $style . '"><is><t>' . $str . '</t></is></c>';
                    }
                }
                $xmlRows .= '</row>';
            }

            $sheetXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                . '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
                . '<sheetData>' . $xmlRows . '</sheetData>'
                . '</worksheet>';

            $zip->addFromString("xl/worksheets/sheet{$idx}.xml", $sheetXml);
            $idx++;
        }

        $zip->close();
        $binary = file_get_contents($tmpPath);
        @unlink($tmpPath);

        return $binary ?: '';
    }

    protected function colLetter(int $index): string
    {
        $letter = '';
        while ($index >= 0) {
            $letter = chr(65 + ($index % 26)) . $letter;
            $index = intdiv($index, 26) - 1;
        }
        return $letter;
    }
}
