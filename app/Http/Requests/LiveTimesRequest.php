<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

/** `stops` or `lines`: up to 80 "<agency>:<id>" values, separated by commas. */
final class LiveTimesRequest extends FormRequest
{
    public const MOST = 80;

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return ['ids' => ['required', 'array', 'max:'.self::MOST], 'ids.*' => ['string', 'max:100', 'regex:/^[A-Z0-9]{1,16}:[^,:]+$/']];
    }

    /** @return array<string, list<string>> ids by agency */
    public function byAgency(): array
    {
        $ids = [];
        foreach ($this->validated('ids') as $id) {
            [$agency, $rest] = explode(':', $id, 2);
            $ids[$agency][] = $rest;
        }

        return $ids;
    }

    protected function prepareForValidation(): void
    {
        $value = $this->query('stops') ?? $this->query('lines');
        $this->merge(['ids' => is_string($value) && $value !== '' ? array_values(array_unique(explode(',', $value))) : []]);
    }
}
