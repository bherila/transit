<?php

namespace App\Http\Requests;

use App\Transit\Region;
use Illuminate\Foundation\Http\FormRequest;

final class SavePinsRequest extends FormRequest
{
    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'pins' => ['present', 'array:'.implode(',', array_keys(Region::all())), 'max:20'],
            'pins.*' => ['array', 'list', 'max:50'],
            'pins.*.*' => ['string', 'max:100', 'regex:/^[A-Z0-9]{1,16}:[^,:]+$/', 'distinct'],
        ];
    }
}
